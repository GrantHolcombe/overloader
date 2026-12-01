"""Workouts (grouping entries) and routines (saved exercise lists)."""


def ex_id(client, headers, name):
    rows = client.get("/api/exercises", headers=headers).json()
    return next(e["id"] for e in rows if e["name"] == name)


def log(client, headers, exercise, **extra):
    body = {"weight": 100, "reps": 8, "sets": 3, **extra}
    return client.post(f"/api/exercises/{exercise}/logs", json=body, headers=headers).json()


def test_group_rename_and_ungroup(client, signed_in):
    h = signed_in()
    bench, squat = ex_id(client, h, "Bench Press"), ex_id(client, h, "Back Squat")
    a, b, c = log(client, h, bench), log(client, h, squat), log(client, h, squat)

    w = client.post(
        "/api/workouts", json={"name": "Push", "entry_ids": [a["id"], b["id"]]}, headers=h
    )
    assert w.status_code == 201
    workout = w.json()
    assert [e["id"] for e in workout["entries"]] == [a["id"], b["id"]]
    assert workout["entries"][0]["exercise"]["name"] == "Bench Press"

    # Replacing the entries moves c in and b out; renaming works alongside.
    w = client.patch(
        f"/api/workouts/{workout['id']}", json={"name": "Legs", "entry_ids": [c["id"]]}, headers=h
    ).json()
    assert (w["name"], [e["id"] for e in w["entries"]]) == ("Legs", [c["id"]])

    # The day's logs say which workout each entry is in.
    logs = client.get(f"/api/exercises/{squat}/logs", headers=h).json()
    assert {e["id"]: e["workout_id"] for e in logs} == {b["id"]: None, c["id"]: workout["id"]}

    # Deleting ungroups; entries stay.
    assert client.delete(f"/api/workouts/{workout['id']}", headers=h).status_code == 204
    logs = client.get(f"/api/exercises/{squat}/logs", headers=h).json()
    assert len(logs) == 2 and all(e["workout_id"] is None for e in logs)


def test_workouts_are_private(client, signed_in):
    alice, bob = signed_in("alice@example.com"), signed_in("bob@example.com")
    bench = ex_id(client, alice, "Bench Press")
    mine = log(client, alice, bench)
    theirs = log(client, bob, bench)

    # Bob can't group Alice's entry, see her workout, or log into it.
    assert (
        client.post(
            "/api/workouts", json={"name": "x", "entry_ids": [mine["id"]]}, headers=bob
        ).status_code
        == 404
    )
    w = client.post(
        "/api/workouts", json={"name": "A", "entry_ids": [mine["id"]]}, headers=alice
    ).json()
    assert client.get(f"/api/workouts/{w['id']}", headers=bob).status_code == 404
    r = client.post(
        f"/api/exercises/{bench}/logs",
        json={"weight": 1, "reps": 1, "sets": 1, "workout_id": w["id"]},
        headers=bob,
    )
    assert r.status_code == 404
    assert theirs["workout_id"] is None


def test_routine_crud_and_order(client, signed_in):
    h = signed_in()
    ids = [ex_id(client, h, n) for n in ("Back Squat", "Bench Press", "Barbell Row")]
    r = client.post("/api/routines", json={"name": "Full body A", "exercise_ids": ids}, headers=h)
    assert r.status_code == 201
    routine = r.json()
    assert [e["name"] for e in routine["exercises"]] == ["Back Squat", "Bench Press", "Barbell Row"]

    # Reorder and drop one; the same exercise twice is allowed (e.g. a finisher).
    new_order = [ids[2], ids[0], ids[2]]
    routine = client.patch(
        f"/api/routines/{routine['id']}", json={"exercise_ids": new_order}, headers=h
    ).json()
    assert [e["id"] for e in routine["exercises"]] == new_order
    assert [x["name"] for x in client.get("/api/routines", headers=h).json()] == ["Full body A"]

    assert (
        client.post(
            "/api/routines", json={"name": "Empty", "exercise_ids": []}, headers=h
        ).status_code
        == 422
    )
    assert client.delete(f"/api/routines/{routine['id']}", headers=h).status_code == 204
    assert client.get("/api/routines", headers=h).json() == []


def test_start_a_routine_and_log_into_it(client, signed_in):
    h = signed_in()
    squat, bench = ex_id(client, h, "Back Squat"), ex_id(client, h, "Bench Press")
    routine = client.post(
        "/api/routines", json={"name": "Day 1", "exercise_ids": [squat, bench]}, headers=h
    ).json()

    w = client.post(
        "/api/workouts", json={"name": "Day 1", "routine_id": routine["id"]}, headers=h
    ).json()
    assert w["entries"] == []
    assert [e["name"] for e in w["routine_exercises"]] == ["Back Squat", "Bench Press"]

    entry = log(client, h, squat, workout_id=w["id"])
    assert entry["workout_id"] == w["id"]
    w = client.get(f"/api/workouts/{w['id']}", headers=h).json()
    assert [e["exercise"]["name"] for e in w["entries"]] == ["Back Squat"]

    # Deleting the routine keeps the workout and its entries.
    client.delete(f"/api/routines/{routine['id']}", headers=h)
    w = client.get(f"/api/workouts/{w['id']}", headers=h).json()
    assert (w["routine_id"], len(w["entries"])) == (None, 1)


def test_routines_are_private_and_custom_exercises_count(client, signed_in):
    alice, bob = signed_in("alice@example.com"), signed_in("bob@example.com")
    custom = client.post(
        "/api/exercises",
        json={"name": "Sled Push", "equipment": "Other", "muscle_group": "Legs"},
        headers=alice,
    ).json()
    r = client.post(
        "/api/routines", json={"name": "Mine", "exercise_ids": [custom["id"]]}, headers=alice
    ).json()
    assert client.get(f"/api/routines/{r['id']}", headers=bob).status_code == 404
    # Bob can't put Alice's custom exercise in his routine.
    assert (
        client.post(
            "/api/routines", json={"name": "B", "exercise_ids": [custom["id"]]}, headers=bob
        ).status_code
        == 404
    )
    # Deleting the custom exercise removes it from the routine.
    client.delete(f"/api/exercises/{custom['id']}", headers=alice)
    assert client.get(f"/api/routines/{r['id']}", headers=alice).json()["exercises"] == []
