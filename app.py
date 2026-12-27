from datetime import date, datetime, timedelta
import sqlite3

from flask import Flask, flash, redirect, render_template, request, url_for

app = Flask(__name__)
app.secret_key = "change-this-secret-key"
DATABASE = "weekly_tasks.db"

OWNER_NAME = "Rajat"
STATUSES = ("To do", "In progress", "Completed")


def db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    connection = db()
    connection.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            task_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'To do'
        )
    """)
    connection.commit()
    connection.close()


def week_dates():
    today = date.today()
    monday = today - timedelta(days=today.weekday())
    return [monday + timedelta(days=i) for i in range(7)]


def time_greeting():
    hour = datetime.now().hour
    if hour < 12:
        return "Good morning"
    if hour < 17:
        return "Good afternoon"
    return "Good evening"


@app.route("/", methods=["GET", "POST"])
def dashboard():
    today_date = date.today()
    today_iso = today_date.isoformat()
    dates = week_dates()
    start, end = dates[0].isoformat(), dates[-1].isoformat()

    if request.method == "POST":
        title = request.form.get("title", "").strip()
        task_date = request.form.get("task_date", "")
        if not title:
            flash("Please enter a task title.", "error")
        else:
            try:
                chosen_date = date.fromisoformat(task_date)
                if not (dates[0] <= chosen_date <= dates[-1]):
                    raise ValueError
                connection = db()
                connection.execute(
                    "INSERT INTO tasks (title, task_date, status) VALUES (?, ?, 'To do')",
                    (title, task_date),
                )
                connection.commit()
                connection.close()
                flash(f"Added “{title[:48]}{'…' if len(title) > 48 else ''}” to {chosen_date.strftime('%A')}.", "success")
            except ValueError:
                flash("Choose a date within the current week.", "error")
        return redirect(url_for("dashboard"))

    connection = db()
    tasks = connection.execute(
        "SELECT * FROM tasks WHERE task_date BETWEEN ? AND ? ORDER BY task_date, id",
        (start, end),
    ).fetchall()
    connection.close()

    daily = []
    day_groups = []
    for day in dates:
        day_iso = day.isoformat()
        day_tasks = [task for task in tasks if task["task_date"] == day_iso]
        day_completed = sum(task["status"] == "Completed" for task in day_tasks)
        day_in_progress = sum(task["status"] == "In progress" for task in day_tasks)
        day_todo = len(day_tasks) - day_completed - day_in_progress
        day_progress = round(day_completed / len(day_tasks) * 100) if day_tasks else 0
        is_today = day_iso == today_iso

        daily.append({
            "label": day.strftime("%a"),
            "full_label": day.strftime("%A, %d %b"),
            "iso": day_iso,
            "total": len(day_tasks),
            "completed": day_completed,
            "in_progress": day_in_progress,
            "todo": day_todo,
            "remaining": len(day_tasks) - day_completed,
            "is_today": is_today,
        })
        day_groups.append({
            "date": day,
            "iso": day_iso,
            "weekday": day.strftime("%A"),
            "short_day": day.strftime("%a"),
            "short_date": day.strftime("%d %b"),
            "tasks": day_tasks,
            "total": len(day_tasks),
            "completed": day_completed,
            "progress": day_progress,
            "is_today": is_today,
            "is_past": day < today_date,
        })

    total = len(tasks)
    completed = sum(task["status"] == "Completed" for task in tasks)
    in_progress = sum(task["status"] == "In progress" for task in tasks)
    todo_count = total - completed - in_progress
    remaining = total - completed
    progress = round(completed / total * 100) if total else 0

    today_stats = next((d for d in daily if d["is_today"]), {"total": 0, "completed": 0})
    active_days = sum(d["completed"] > 0 for d in daily)
    best_day_entry = max(daily, key=lambda d: d["completed"], default=None)
    best_day = best_day_entry["label"] if best_day_entry and best_day_entry["completed"] > 0 else None

    if total == 0:
        hero_headline = f"Ready for a focused week, {OWNER_NAME}?"
        hero_sub = "Add your top priorities below to build momentum one day at a time."
    elif progress == 100:
        hero_headline = f"Clean sweep this week, {OWNER_NAME}!"
        hero_sub = f"All {total} {'task is' if total == 1 else 'tasks are'} complete. Take a well-earned breather."
    elif progress >= 60:
        hero_headline = f"Strong finish ahead, {OWNER_NAME}."
        hero_sub = f"{completed} of {total} done — just {remaining} {'task' if remaining == 1 else 'tasks'} left to wrap up your week."
    else:
        hero_headline = f"Small steps add up, {OWNER_NAME}."
        hero_sub = f"You have {remaining} {'task' if remaining == 1 else 'tasks'} left this week and {in_progress} currently underway."

    week_label = f"{dates[0].strftime('%d %b')} – {dates[-1].strftime('%d %b %Y')}"
    if dates[0].year != dates[-1].year:
        week_label = f"{dates[0].strftime('%d %b %Y')} – {dates[-1].strftime('%d %b %Y')}"

    return render_template(
        "dashboard.html",
        owner_name=OWNER_NAME,
        owner_initial=OWNER_NAME[0].upper(),
        greeting=time_greeting(),
        hero_headline=hero_headline,
        hero_sub=hero_sub,
        tasks=tasks,
        dates=dates,
        day_groups=day_groups,
        daily=daily,
        total=total,
        completed=completed,
        in_progress=in_progress,
        todo_count=todo_count,
        remaining=remaining,
        progress=progress,
        today=today_iso,
        today_weekday=today_date.strftime("%A"),
        today_day_num=today_date.strftime("%d"),
        today_month=today_date.strftime("%b"),
        today_total=today_stats["total"],
        today_completed=today_stats["completed"],
        active_days=active_days,
        best_day=best_day,
        statuses=STATUSES,
        week_label=week_label,
    )


@app.post("/task/<int:task_id>/status")
def update_status(task_id):
    status = request.form.get("status")
    if status in STATUSES:
        connection = db()
        connection.execute("UPDATE tasks SET status = ? WHERE id = ?", (status, task_id))
        connection.commit()
        connection.close()
    return redirect(url_for("dashboard"))


@app.post("/task/<int:task_id>/delete")
def delete_task(task_id):
    connection = db()
    connection.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
    connection.commit()
    connection.close()
    flash("Task deleted.", "success")
    return redirect(url_for("dashboard"))


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
