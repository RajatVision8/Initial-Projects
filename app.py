from datetime import date, timedelta
import sqlite3

from flask import Flask, flash, redirect, render_template, request, url_for

app = Flask(__name__)
app.secret_key = "change-this-secret-key"
DATABASE = "weekly_tasks.db"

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


@app.route("/", methods=["GET", "POST"])
def dashboard():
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
                flash("Task added.", "success")
            except ValueError:
                flash("Choose a date within the current week.", "error")
        return redirect(url_for("dashboard"))

    connection = db()
    tasks = connection.execute(
        "SELECT * FROM tasks WHERE task_date BETWEEN ? AND ? ORDER BY task_date, id",
        (start, end),
    ).fetchall()

    daily = []
    for day in dates:
        day_tasks = [task for task in tasks if task["task_date"] == day.isoformat()]
        daily.append({
            "label": day.strftime("%a"),
            "total": len(day_tasks),
            "completed": sum(task["status"] == "Completed" for task in day_tasks),
        })

    total = len(tasks)
    completed = sum(task["status"] == "Completed" for task in tasks)
    in_progress = sum(task["status"] == "In progress" for task in tasks)
    progress = round(completed / total * 100) if total else 0
    connection.close()

    return render_template(
        "dashboard.html",
        tasks=tasks,
        dates=dates,
        daily=daily,
        total=total,
        completed=completed,
        in_progress=in_progress,
        progress=progress,
        today=date.today().isoformat(),
        statuses=STATUSES,
        week_label=f"{dates[0].strftime('%d %b')} – {dates[-1].strftime('%d %b %Y')}",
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
