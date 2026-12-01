#!/usr/bin/env python3
"""Fail Forward Network - backend (Django + SQLite JSON API). The frontend lives in the frontend/ folder.
Run:  pip install -r requirements.txt   then   python server.py   then open http://127.0.0.1:8000
Data lives in ffn.sqlite3 next to this file (users, posts, likes, reports, chats, activity log)."""
import json, os, re, sys
from datetime import datetime, timedelta, timezone as dtz
import django
from django.conf import settings

BASE = os.path.dirname(os.path.abspath(__file__))
FRONT = os.path.join(BASE, "frontend")

sys.modules.setdefault("ffn", sys.modules[__name__])  # lets this single file act as the Django app "ffn"
if not settings.configured:
    settings.configure(
        DEBUG=True, SECRET_KEY="change-this-before-deploying", ALLOWED_HOSTS=["*"], ROOT_URLCONF=__name__,
        INSTALLED_APPS=["ffn"], DEFAULT_AUTO_FIELD="django.db.models.BigAutoField", USE_TZ=True,
        DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3",
                               "NAME": os.path.join(BASE, "ffn.sqlite3")}},
        MIDDLEWARE=["django.contrib.sessions.middleware.SessionMiddleware"],
        SESSION_ENGINE="django.contrib.sessions.backends.signed_cookies")
django.setup()
django.apps.apps.get_app_config("ffn").models_module = sys.modules[__name__]  # so syncdb creates our tables

from django.db import models
from django.db.models import Count, Q
from django.http import FileResponse, JsonResponse
from django.views.static import serve
from django.urls import path
from django.utils import timezone
from django.contrib.auth.hashers import make_password, check_password

CATS = ["Healthcare & Medicine", "Technology & Engineering", "Business, Finance & Law", "Education & Research",
        "Skilled Trades & Construction", "Retail, Hospitality & Logistics", "Agriculture & Natural Resources",
        "Public Safety & Media"]
REASONS = ["Harassment and bullying", "Scams, fraud, and phishing", "Impersonation and fake accounts",
           "Spam and misinformation", "Policy or legal violations"]
COLLEGE = ["Engineering", "Humanities", "Medical", "Computer Science"]
BAD = ("fuck", "shit", "bitch", "nigg", "porn", "rape", "nazi", "asshole", "cunt", "dick", "admin", "moderator")
ROLES = ["user", "moderator", "admin"]
PERMS = {"user": {"post.create", "post.like", "chat.use", "report.create"}}
PERMS["moderator"] = PERMS["user"] | {"post.delete_any", "report.view", "report.resolve", "user.suspend"}
PERMS["admin"] = PERMS["moderator"] | {"role.assign", "activity.view", "user.create"}
PERM_INFO = {"post.create": "Create posts", "post.like": "Like posts", "chat.use": "Use chat", "report.create": "Report users",
             "post.delete_any": "Delete any post", "report.view": "View reports", "report.resolve": "Resolve reports",
             "user.suspend": "Suspend / restore users", "role.assign": "Assign roles and edit role permissions",
             "activity.view": "View activity log", "user.create": "Create user accounts"}
CUSTOM_OK = {"post.create", "post.like", "chat.use", "report.create", "post.delete_any", "report.view",
             "report.resolve", "user.suspend"}  # custom roles may only use moderator-level permissions
LOCKED_ROLE = "admin"  # admin permissions can't be edited, so the admin can never lock themselves out
PW = re.compile(r"^(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$")


# ---------------------------------------------------------------- database
class M(models.Model):
    class Meta:
        abstract = True
        app_label = "ffn"


class User(M):
    name = models.CharField(max_length=100)
    email = models.EmailField(unique=True)
    password = models.CharField(max_length=200)
    nickname = models.CharField(max_length=30, unique=True, null=True, blank=True)
    linkedin = models.URLField()
    phone = models.CharField(max_length=20)
    region = models.CharField(max_length=60, blank=True)
    org = models.CharField(max_length=120)  # company (professional) or institute (student)
    github = models.URLField(blank=True)
    age = models.PositiveSmallIntegerField()
    utype = models.CharField(max_length=15)  # Student / Professional
    extra = models.JSONField(default=dict)  # type-specific answers
    role = models.CharField(max_length=15, default="user")  # user / moderator / admin (see PERMS)
    active = models.BooleanField(default=True)  # False = suspended
    created = models.DateTimeField(auto_now_add=True)

    @property
    def handle(self):
        return self.nickname or self.name


class Post(M):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    category = models.CharField(max_length=60)
    body = models.TextField()
    created = models.DateTimeField(auto_now_add=True)


class Like(M):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")


class Report(M):
    reporter = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    target = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    reason = models.CharField(max_length=60)
    status = models.CharField(max_length=10, default="open")  # open / resolved
    created = models.DateTimeField(auto_now_add=True)


class Activity(M):  # activity monitoring log
    user = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=40)
    detail = models.CharField(max_length=200, blank=True)
    created = models.DateTimeField(auto_now_add=True)


class RoleConfig(M):  # admin-edited permissions for a role; no row = use the PERMS defaults
    role = models.CharField(max_length=15, unique=True)
    perms = models.JSONField(default=list)


class Room(M):
    name = models.CharField(max_length=60, blank=True)
    is_group = models.BooleanField(default=False)
    members = models.ManyToManyField(User)


class Message(M):
    room = models.ForeignKey(Room, on_delete=models.CASCADE)
    sender = models.ForeignKey(User, on_delete=models.CASCADE)
    text = models.TextField()
    created = models.DateTimeField(auto_now_add=True)


# ---------------------------------------------------------------- helpers
def J(d, s=200):
    return JsonResponse(d, status=s, safe=False)


def E(msg, s=400):
    return J({"error": msg}, s)


def log(u, action, detail=""):
    Activity.objects.create(user=u, action=action, detail=detail[:200])


def all_roles():  # built-in roles first, then admin-created custom roles
    return ROLES + [c.role for c in RoleConfig.objects.order_by("id") if c.role not in ROLES]


def perms(role):
    if role != LOCKED_ROLE:
        c = RoleConfig.objects.filter(role=role).first()
        if c:
            s = {x for x in c.perms if x in PERM_INFO}
            return s if role in ROLES else s & CUSTOM_OK
    return set(PERMS.get(role, ()))


def can(u, perm):
    return perm in perms(u.role)


def api(f=None, perm=None):  # login required (+ optional permission) + JSON body parsing
    if f is None:
        return lambda g: api(g, perm)

    def w(r, *a, **k):
        u = User.objects.filter(id=r.session.get("uid")).first()
        if not u:
            return E("Please log in.", 401)
        if not u.active:
            r.session.flush()
            return E("This account is suspended.", 403)
        if perm and not can(u, perm):
            return E("You don't have permission to do that.", 403)
        try:
            r.d = json.loads(r.body or "{}")
        except ValueError:
            r.d = {}
        return f(r, u, *a, **k)
    return w


def ser(u):
    d = {k: getattr(u, k) for k in ("id", "name", "email", "linkedin", "phone", "region", "org", "github", "age", "utype")}
    d["nickname"] = u.nickname or ""
    d["role"] = u.role
    d["permissions"] = sorted(perms(u.role))
    d.update(u.extra)
    return d


def find(name):
    return User.objects.filter(Q(nickname__iexact=name) | Q(name__iexact=name)).first()


def validate(d, me=None, need_pw=True):
    s = lambda k: str(d.get(k) or "").strip()
    if any(not s(k) for k in ("name", "email", "linkedin", "phone", "org", "age", "utype")):
        return None, "Please fill in all required fields."
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", s("email")):
        return None, "Enter a valid email address."
    if "linkedin.com" not in s("linkedin").lower():
        return None, "Enter a valid LinkedIn URL."
    if s("github") and "github.com" not in s("github").lower():
        return None, "Enter a valid GitHub URL."
    if not re.fullmatch(r"\+?[\d\s\-]{7,18}", s("phone")):
        return None, "Enter a valid phone number."
    if not s("age").isdigit() or not 13 <= int(s("age")) <= 100:
        return None, "Age must be between 13 and 100."
    ut, ex = s("utype"), {}
    if ut == "Professional":
        keys = ["profession_name", "experience"]
    elif ut == "Student":
        lv = s("level")
        if lv not in ("School", "College", "University"):
            return None, "Choose your level of study."
        keys = ["level", "grade", "subject"] + (["working"] if lv == "University" else [])
        if lv == "College" and s("subject") not in COLLEGE:
            return None, "Choose engineering, humanities, medical or computer science."
        if lv == "University" and s("working") == "Yes":
            keys.append("work_field")
    else:
        return None, "Choose student or professional."
    for k in keys:
        if not s(k):
            return None, "Please fill in all required fields."
        ex[k] = s(k)
    q = User.objects.filter(email__iexact=s("email"))
    if me:
        q = q.exclude(id=me.id)
    if q.exists():
        return None, "That email is already registered."
    nick = s("nickname") if me else ""
    if nick:
        if not re.fullmatch(r"[A-Za-z0-9_.]{3,30}", nick) or any(b in nick.lower() for b in BAD):
            return None, "Choose a different nickname (3-30 letters, numbers, _ or . and nothing inappropriate)."
        if User.objects.filter(nickname__iexact=nick).exclude(id=me.id).exists():
            return None, "That nickname is taken."
    pw = str(d.get("password") or "")
    if (need_pw or pw) and not PW.match(pw):
        return None, "Password needs 8+ characters, one capital letter and one special character."
    v = {k: s(k) for k in ("name", "email", "linkedin", "phone", "region", "org", "github")}
    v.update(age=int(s("age")), utype=ut, extra=ex, nickname=nick or None, password=pw)
    return v, None


def save(u, v):
    for k in ("name", "email", "linkedin", "phone", "region", "org", "github", "age", "utype", "extra"):
        setattr(u, k, v[k])
    if u.id:
        u.nickname = v["nickname"]
    if v["password"]:
        u.password = make_password(v["password"])
    u.save()


ROLE_INFO = {"user": "Regular member: post, like, chat, report users, delete own posts.",
             "moderator": "Everything a user can do, plus delete any post, handle reports, suspend regular users.",
             "admin": "Full control: assign roles, edit what the user and moderator roles can do, view the activity log, suspend anyone else. Admin permissions are fixed."}
DEMO = [("admin", "Demo Admin", "demo.admin@itams.local", "Admin@1234"),
        ("moderator", "Demo Moderator", "demo.moderator@itams.local", "Moderator@1234"),
        ("user", "Demo User", "demo.user@itams.local", "User@1234")]


def seed():  # test accounts, only created when you run: python server.py --seed
    for role, name, email, pw in DEMO:
        u = User.objects.filter(email__iexact=email).first() or User(email=email)
        u.name, u.role, u.active, u.password = name, role, True, make_password(pw)
        u.linkedin, u.phone, u.org, u.age, u.utype = "https://linkedin.com/in/" + role, "1234567", "ITAMS", 30, "Professional"
        u.extra = {"profession_name": "Tester", "experience": "1"}
        u.save()
    seed_reports()


SAMPLE_REPORTS = [  # (reporter email, target name, reason, status)
    ("demo.user@itams.local", "Sample Spammer", "Spam and misinformation", "open"),
    ("demo.user@itams.local", "Sample Scammer", "Scams, fraud, and phishing", "open"),
    ("demo.moderator@itams.local", "Sample Scammer", "Impersonation and fake accounts", "open"),
    ("test@itams.local", "Sample Spammer", "Harassment and bullying", "open"),
    ("demo.user@itams.local", "Sample Spammer", "Policy or legal violations", "resolved")]


def seed_reports():  # sample reports for trying out the Moderation > Reports tab (safe to run repeatedly)
    for name in ("Sample Spammer", "Sample Scammer"):
        email = name.lower().replace(" ", ".") + "@itams.local"
        if not User.objects.filter(email=email).exists():
            User.objects.create(name=name, email=email, password=make_password(None), linkedin="https://linkedin.com/in/sample",
                                phone="1234567", org="Sample", age=30, utype="Professional",
                                extra={"profession_name": "Sample", "experience": "1"})
    for rep, target, reason, status in SAMPLE_REPORTS:
        a, b = User.objects.filter(email=rep).first(), User.objects.filter(name=target).first()
        if a and b:
            Report.objects.get_or_create(reporter=a, target=b, reason=reason, defaults={"status": status})


# ---------------------------------------------------------------- API views
def v_register(r):
    try:
        d = json.loads(r.body or "{}")
    except ValueError:
        d = {}
    v, err = validate(d)
    if err:
        return E(err)
    u = User(role="user" if User.objects.exists() else "admin")  # first account bootstraps as admin
    save(u, v)
    r.session["uid"] = u.id
    log(u, "register", u.utype)
    return J(ser(u))


def v_login(r):
    try:
        d = json.loads(r.body or "{}")
    except ValueError:
        d = {}
    u = User.objects.filter(email__iexact=str(d.get("email", "")).strip()).first()
    n = str(d.get("name", "")).strip().lower()
    if u and check_password(str(d.get("password", "")), u.password) and n in (u.name.lower(), (u.nickname or "").lower()):
        if not u.active:
            log(u, "blocked_login")
            return E("This account is suspended.", 403)
        r.session["uid"] = u.id
        log(u, "login")
        return J(ser(u))
    log(None, "failed_login", str(d.get("email", "")))
    return E("Your name, email or password is incorrect.", 401)


def v_logout(r):
    r.session.flush()
    return J({"ok": True})


@api
def v_me(r, u):
    if r.method == "PUT":
        v, err = validate(r.d, me=u, need_pw=False)
        if err:
            return E(err)
        save(u, v)
        log(u, "edit_profile")
    return J(ser(u))


@api
def v_posts(r, u):
    if r.method == "POST":
        if not can(u, "post.create"):
            return E("You don't have permission to do that.", 403)
        body, cat = str(r.d.get("body", "")).strip(), r.d.get("category")
        if cat not in CATS:
            return E("Choose a profession category.")
        if not body:
            return E("Write something first.")
        if len(body.split()) > 500:
            return E("Posts must be under 500 words.")
        p = Post.objects.create(user=u, category=cat, body=body)
        log(u, "post", cat)
        return J({"id": p.id})
    g = r.GET
    qs = Post.objects.select_related("user").annotate(n=Count("likes"))
    if g.get("q"):
        qs = qs.filter(Q(body__icontains=g["q"]) | Q(user__name__icontains=g["q"]) | Q(user__nickname__icontains=g["q"]))
    if g.get("category") in CATS:
        qs = qs.filter(category=g["category"])
    if g.get("date"):  # calendar pick: the whole chosen day in the viewer's own timezone
        try:
            start = datetime.strptime(g["date"], "%Y-%m-%d").replace(tzinfo=dtz.utc) + timedelta(minutes=int(g.get("tz", 0)))
        except ValueError:
            return E("Pick a valid date.")
        qs = qs.filter(created__gte=start, created__lt=start + timedelta(days=1))
    if g.get("days", "0").isdigit() and int(g.get("days", "0")):
        qs = qs.filter(created__gte=timezone.now() - timedelta(days=int(g["days"])))
    qs = list(qs.order_by("-created")[:100])
    liked = set(Like.objects.filter(user=u, post__in=qs).values_list("post_id", flat=True))
    return J([{"id": p.id, "author": p.user.handle, "utype": p.user.utype, "category": p.category, "body": p.body,
               "created": p.created.strftime("%d %b %Y, %H:%M"), "iso": p.created.isoformat(), "likes": p.n, "liked": p.id in liked, "mine": p.user_id == u.id} for p in qs])


@api(perm="post.like")
def v_like(r, u, pid):
    p = Post.objects.filter(id=pid).first()
    if not p:
        return E("Post not found.", 404)
    l = Like.objects.filter(user=u, post=p).first()
    if l:
        l.delete()
    else:
        Like.objects.create(user=u, post=p)
        log(u, "like", str(pid))
    return J({"likes": p.likes.count(), "liked": not l})


@api
def v_users(r, u):
    q = r.GET.get("q", "").strip()
    if not q:
        return J([])
    qs = User.objects.filter(Q(name__icontains=q) | Q(nickname__icontains=q)).exclude(id=u.id)[:10]
    return J([{"id": x.id, "handle": x.handle, "utype": x.utype, "org": x.org} for x in qs])


@api(perm="report.create")
def v_report(r, u):
    pid = str(r.d.get("post_id", ""))
    post = Post.objects.select_related("user").filter(id=pid).first() if pid.isdigit() else None
    t = post.user if post else find(str(r.d.get("username", "")).strip())
    if not t or t == u:
        return E("We couldn't find that username.")
    if r.d.get("reason") not in REASONS:
        return E("Choose a reason.")
    Report.objects.create(reporter=u, target=t, reason=r.d["reason"])
    log(u, "report", "%s: %s%s" % (t.handle, r.d["reason"], " (post %s)" % post.id if post else ""))
    return J({"ok": True})


def label(room, u):
    hs = [m.handle for m in room.members.all() if m != u]
    return (room.name or ", ".join(hs)) if room.is_group else (hs[0] if hs else "(empty)")


def pick_users(raw):  # list of user ids / usernames (or a comma separated string) -> users
    names = [x.strip() for x in raw.split(",")] if isinstance(raw, str) else (raw or [])
    out = []
    for n in names:
        if n == "" or n is None:
            continue
        t = User.objects.filter(id=n).first() if isinstance(n, int) else find(str(n).strip())
        if not t:
            return None, "No user named %s." % n
        if t not in out:
            out.append(t)
    return out, None


@api(perm="chat.use")
def v_rooms(r, u):
    if r.method == "POST":
        found, err = pick_users(r.d.get("members"))
        if err:
            return E(err)
        others = [t for t in found if t != u]
        group = bool(r.d.get("group")) or len(others) > 1
        if not others:
            return E("Add at least one other person.")
        if group and len(others) < 2:
            return E("A group needs at least 2 other people.")
        if not group:
            ex = Room.objects.filter(is_group=False, members=u).filter(members=others[0]).first()
            if ex:
                return J({"id": ex.id})
        room = Room.objects.create(is_group=group, name=str(r.d.get("name", "")).strip()[:60] if group else "")
        room.members.add(u, *others)
        log(u, "new_chat", "group" if group else "dm")
        return J({"id": room.id})
    out = []
    for x in Room.objects.filter(members=u).prefetch_related("members"):
        m = Message.objects.filter(room=x).select_related("sender").order_by("-id").first()
        pre = "" if not m else "You: " if m.sender_id == u.id else (m.sender.handle + ": ") if x.is_group else ""
        out.append((m.id if m else 0, x.id, {"id": x.id, "label": label(x, u), "is_group": x.is_group, "count": x.members.count(),
                                             "last": (pre + m.text)[:60] if m else ""}))
    return J([o[2] for o in sorted(out, key=lambda o: o[:2], reverse=True)])


@api(perm="chat.use")
def v_members(r, u, rid):  # POST: any member adds people to a group; DELETE: leave the group
    room = Room.objects.filter(id=rid, members=u, is_group=True).first()
    if not room:
        return E("Group not found.", 404)
    if r.method == "DELETE":
        room.members.remove(u)
        log(u, "leave_group", "room %s" % rid)
        if not room.members.exists():
            room.delete()
        return J({"ok": True})
    found, err = pick_users(r.d.get("members"))
    if err:
        return E(err)
    added = [t for t in found if not room.members.filter(id=t.id).exists()]
    if not added:
        return E("Pick at least one person who is not in the group yet.")
    room.members.add(*added)
    log(u, "add_members", "room %s: %s" % (rid, ", ".join(t.handle for t in added)))
    return J({"added": [t.handle for t in added]})


@api(perm="chat.use")
def v_messages(r, u, rid):
    room = Room.objects.filter(id=rid, members=u).first()
    if not room:
        return E("Chat not found.", 404)
    if r.method == "POST":
        t = str(r.d.get("text", "")).strip()[:2000]
        if t:
            Message.objects.create(room=room, sender=u, text=t)
            log(u, "message", "room %s" % rid)
    ms = list(Message.objects.filter(room=room).select_related("sender").order_by("-id")[:200])[::-1]
    return J({"id": room.id, "title": label(room, u), "is_group": room.is_group,
              "members": [{"id": m.id, "handle": m.handle, "utype": m.utype, "me": m.id == u.id} for m in room.members.all()],
              "messages": [{"id": m.id, "sender": m.sender.handle, "mine": m.sender_id == u.id, "text": m.text} for m in ms]})


# ---------------------------------------------------------------- moderation / admin views
@api
def v_post(r, u, pid):  # DELETE: authors delete their own posts, post.delete_any may delete any
    p = Post.objects.filter(id=pid).first()
    if not p:
        return E("Post not found.", 404)
    if r.method == "PUT":  # authors edit their own posts
        if p.user_id != u.id or not can(u, "post.create"):
            return E("You can only edit your own posts.", 403)
        body, cat = str(r.d.get("body", "")).strip(), r.d.get("category")
        if cat not in CATS:
            return E("Choose a profession category.")
        if not body:
            return E("Write something first.")
        if len(body.split()) > 500:
            return E("Posts must be under 500 words.")
        p.body, p.category = body, cat
        p.save()
        log(u, "edit_post", "post %s" % pid)
        return J({"ok": True})
    if r.method != "DELETE":
        return E("Method not allowed.", 405)
    if p.user_id != u.id and not can(u, "post.delete_any"):
        return E("You don't have permission to do that.", 403)
    p.delete()
    log(u, "delete_post", "post %s" % pid)
    return J({"ok": True})


@api(perm="report.view")
def v_reports(r, u):
    qs = Report.objects.select_related("reporter", "target").order_by("-id")
    if r.GET.get("status") in ("open", "resolved"):
        qs = qs.filter(status=r.GET["status"])
    return J([{"id": x.id, "reporter": x.reporter.handle, "target": x.target.handle, "target_id": x.target_id,
               "reason": x.reason, "status": x.status, "created": x.created.strftime("%d %b %Y, %H:%M")}
              for x in qs[:100]])


@api(perm="report.resolve")
def v_report_resolve(r, u, rid):
    x = Report.objects.filter(id=rid).first()
    if not x:
        return E("Report not found.", 404)
    x.status = "resolved"
    x.save()
    log(u, "resolve_report", "report %s" % rid)
    return J({"ok": True})


@api(perm="user.suspend")
def v_user_list(r, u):
    return J([{"id": x.id, "handle": x.handle, "utype": x.utype, "role": x.role, "active": x.active}
              for x in User.objects.order_by("id")[:200]])


@api(perm="user.suspend")
def v_user_suspend(r, u, uid):
    t = User.objects.filter(id=uid).first()
    if not t:
        return E("User not found.", 404)
    if t == u:
        return E("You can't suspend yourself.")
    if t.role != "user" and u.role != "admin":  # moderators may only act on regular users
        return E("You don't have permission to do that.", 403)
    t.active = bool(r.d.get("active"))
    t.save()
    log(u, "restore_user" if t.active else "suspend_user", t.handle)
    return J({"ok": True, "active": t.active})


@api(perm="role.assign")
def v_user_role(r, u, uid):
    t = User.objects.filter(id=uid).first()
    role = r.d.get("role")
    if not t:
        return E("User not found.", 404)
    if role not in all_roles():
        return E("Choose a valid role.")
    if t == u:
        return E("You can't change your own role.")
    t.role = role
    t.save()
    log(u, "set_role", "%s: %s" % (t.handle, role))
    return J({"ok": True, "role": role})


@api(perm="activity.view")
def v_activity(r, u):
    return J([{"id": a.id, "user": a.user.handle if a.user else "-", "action": a.action, "detail": a.detail,
               "created": a.created.strftime("%d %b %Y, %H:%M")}
              for a in Activity.objects.select_related("user").order_by("-id")[:100]])


def v_help(r):  # public; demo logins are listed only if the demo accounts exist (python server.py --seed)
    have = set(User.objects.filter(email__in=[d[2] for d in DEMO]).values_list("email", flat=True))
    return J({"roles": [{"role": k, "info": ROLE_INFO.get(k, "Custom role created by an admin."), "permissions": [{"perm": x, "label": PERM_INFO[x]} for x in PERM_INFO if x in perms(k)],
                           "custom": k in ROLES and k != LOCKED_ROLE and RoleConfig.objects.filter(role=k).exists(),
                           "builtin": k in ROLES} for k in all_roles()],
              "demo": [{"role": a, "name": b, "email": c, "password": d} for a, b, c, d in DEMO if c in have]})


@api(perm="user.create")
def v_user_create(r, u):  # admin creates an account with the chosen role and an initial password
    role = r.d.get("role") or "user"
    if role not in all_roles():
        return E("Choose a valid role.")
    v, err = validate(r.d)
    if err:
        return E(err)
    t = User(role=role)
    save(t, v)
    log(u, "create_user", "%s: %s" % (t.handle, role))
    return J({"id": t.id, "handle": t.handle, "role": role})


def role_name_error(name, old=None):
    if not re.fullmatch(r"[a-z0-9]{3,15}", name):
        return "Role name must be 3-15 letters or numbers."
    if name in ROLES or (name != old and RoleConfig.objects.filter(role=name).exists()):
        return "That role name is already used."


def allowed_perms(role):
    return list(PERM_INFO) if role in ROLES else [p for p in PERM_INFO if p in CUSTOM_OK]


def perm_error(ps, role):
    if not isinstance(ps, list) or any(x not in allowed_perms(role) for x in ps):
        return "Invalid permissions." if role in ROLES else "Custom roles can only use moderator-level permissions."


@api
def v_role_names(r, u):
    return J(all_roles())


@api(perm="role.assign")
def v_roles(r, u):  # GET lists roles, POST {"name", "permissions"} creates a custom role
    if r.method == "POST":
        name, ps = str(r.d.get("name", "")).strip().lower(), r.d.get("permissions") or []
        err = role_name_error(name) or perm_error(ps, name)
        if err:
            return E(err)
        RoleConfig.objects.create(role=name, perms=sorted(set(ps)))
        log(u, "create_role", "%s: %s" % (name, ",".join(sorted(set(ps)))))
        return J({"ok": True, "role": name})
    return J({"all": [{"perm": k, "label": v} for k, v in PERM_INFO.items()],
              "custom_allowed": [p for p in PERM_INFO if p in CUSTOM_OK],
              "roles": [{"role": k, "permissions": sorted(perms(k)), "locked": k == LOCKED_ROLE, "builtin": k in ROLES,
                         "allowed": allowed_perms(k), "custom": k in ROLES and RoleConfig.objects.filter(role=k).exists()}
                        for k in all_roles()]})


@api(perm="role.assign")
def v_role_perms(r, u, role):  # PUT {"permissions", "name"?} saves; DELETE resets a built-in role or deletes a custom one
    if role not in all_roles():
        return E("Role not found.", 404)
    if role == LOCKED_ROLE:
        return E("Admin permissions can't be changed.")
    builtin = role in ROLES
    if r.method == "DELETE":
        if not builtin:
            n = User.objects.filter(role=role).count()
            if n:
                return E("%d user(s) still have this role. Reassign them first." % n)
        RoleConfig.objects.filter(role=role).delete()
        log(u, "reset_role_perms" if builtin else "delete_role", role)
        return J({"ok": True})
    if r.method != "PUT":
        return E("Method not allowed.", 405)
    ps = r.d.get("permissions")
    err = perm_error(ps, role)
    name = role if builtin else str(r.d.get("name") or role).strip().lower()
    err = err or (role_name_error(name, role) if name != role else None)
    if err:
        return E(err)
    if builtin:
        RoleConfig.objects.update_or_create(role=role, defaults={"perms": sorted(set(ps))})
    else:
        RoleConfig.objects.filter(role=role).update(role=name, perms=sorted(set(ps)))
        User.objects.filter(role=role).update(role=name)
    log(u, "set_role_perms", "%s: %s" % (name, ",".join(sorted(set(ps)))))
    return J({"ok": True, "role": name})


def index(r):
    return FileResponse(open(os.path.join(FRONT, "index.html"), "rb"), content_type="text/html")


def v_config(r):
    return J({"cats": CATS, "reasons": REASONS})


urlpatterns = [path("", index), path("static/<path:path>", serve, {"document_root": FRONT}),
               path("api/config", v_config), path("api/help", v_help), path("api/register", v_register), path("api/login", v_login),
               path("api/logout", v_logout), path("api/me", v_me), path("api/posts", v_posts),
               path("api/posts/<int:pid>/like", v_like), path("api/posts/<int:pid>", v_post),
               path("api/reports", v_reports), path("api/reports/<int:rid>/resolve", v_report_resolve),
               path("api/users/all", v_user_list), path("api/users/create", v_user_create), path("api/users/<int:uid>/suspend", v_user_suspend),
               path("api/users/<int:uid>/role", v_user_role), path("api/activity", v_activity),
               path("api/roles", v_roles), path("api/role-names", v_role_names), path("api/roles/<str:role>/permissions", v_role_perms),
               path("api/users", v_users), path("api/report", v_report), path("api/rooms", v_rooms), path("api/rooms/<int:rid>/messages", v_messages), path("api/rooms/<int:rid>/members", v_members)]

if __name__ == "__main__":
    from django.core.management import call_command
    call_command("migrate", run_syncdb=True, verbosity=0)
    if "--seed" in sys.argv:
        seed()
        print("Demo accounts ready (see the Help page for logins).")
    print("Fail Forward Network running at http://127.0.0.1:8000  (Ctrl+C to stop)")
    call_command("runserver", "127.0.0.1:8000", use_reloader=False)
