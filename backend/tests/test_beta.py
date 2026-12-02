"""Beta testers and their experiment choices."""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.beta import main as beta_cli
from app.db import get_engine
from app.models import User


def make_beta(email: str, on: bool = True):
    with Session(get_engine()) as db:
        db.execute(update(User).where(User.email == email).values(beta=on))
        db.commit()


def test_everyone_starts_without_beta(client, signed_in):
    me = client.get("/api/me", headers=signed_in()).json()
    assert (me["beta"], me["experiments"]) == (False, {})


def test_only_beta_users_can_choose_experiments(client, signed_in):
    h = signed_in("tester@example.com")
    body = {"experiments": {"after-log": "keep-flash"}}
    assert client.patch("/api/me", json=body, headers=h).status_code == 403

    make_beta("tester@example.com")
    me = client.patch("/api/me", json=body, headers=h).json()
    assert me["experiments"] == {"after-log": "keep-flash"}
    # Other settings leave the choices alone; sending experiments replaces them all.
    assert (
        client.patch("/api/me", json={"unit": "kg"}, headers=h).json()["experiments"]
        == body["experiments"]
    )
    assert client.patch("/api/me", json={"experiments": {}}, headers=h).json()["experiments"] == {}


def test_experiment_choices_are_short_slugs(client, signed_in):
    h = signed_in("tester@example.com")
    make_beta("tester@example.com")
    for bad in (
        {"After Log": "x"},
        {"a": "<script>"},
        {"a": "x" * 41},
        {f"e{i}": "v" for i in range(21)},
    ):
        assert client.patch("/api/me", json={"experiments": bad}, headers=h).status_code == 422


def test_cli_adds_and_removes(client, signed_in, capsys):
    h = signed_in("tester@example.com")
    assert beta_cli(["add", "Tester@Example.com"]) == 0
    client.patch("/api/me", json={"experiments": {"weight-pills": "fixed"}}, headers=h)
    assert beta_cli(["list"]) == 0
    assert "tester@example.com" in capsys.readouterr().out

    assert beta_cli(["remove", "tester@example.com"]) == 0
    me = client.get("/api/me", headers=h).json()
    assert (me["beta"], me["experiments"]) == (False, {})  # back on the defaults
    assert beta_cli(["add", "nobody@example.com"]) == 1
    assert beta_cli(["bogus"]) == 2
    with Session(get_engine()) as db:
        assert db.scalar(select(User.beta).where(User.email == "tester@example.com")) is False
