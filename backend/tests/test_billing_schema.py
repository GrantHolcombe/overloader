"""Plan columns (migration 0012) and comping with `python -m app.comp`."""

import pytest
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.comp import main as comp_cli
from app.db import get_engine
from app.models import StripeEvent, User


def account(email: str) -> User:
    with Session(get_engine()) as db:
        return db.scalars(select(User).where(User.email == email)).one()


def set_plan(email: str, **values):
    with Session(get_engine()) as db:
        db.execute(update(User).where(User.email == email).values(**values))
        db.commit()


def test_everyone_starts_free(client, signed_in):
    signed_in("lifter@example.com")
    user = account("lifter@example.com")
    assert (user.plan, user.plan_source, user.plan_status) == ("free", None, None)
    assert user.plan_cancel_at_period_end is False
    assert user.stripe_customer_id is None


def test_comp_add_list_remove(client, signed_in, capsys):
    signed_in("grant@example.com")
    assert comp_cli(["add", " Grant@Example.com "]) == 0
    user = account("grant@example.com")
    assert (user.plan, user.plan_source, user.plan_status) == ("pro", "comp", "active")
    assert user.plan_updated_at is not None

    assert comp_cli(["list"]) == 0
    assert "grant@example.com" in capsys.readouterr().out

    assert comp_cli(["remove", "grant@example.com"]) == 0
    user = account("grant@example.com")
    assert (user.plan, user.plan_source, user.plan_status) == ("free", None, None)


def test_comp_refuses_someone_paying_through_stripe(client, signed_in):
    signed_in("payer@example.com")
    paying = dict(
        plan="pro",
        plan_source="stripe",
        plan_status="active",
        plan_interval="month",
        stripe_customer_id="cus_test",
        stripe_subscription_id="sub_test",
    )
    set_plan("payer@example.com", **paying)
    assert comp_cli(["add", "payer@example.com"]) == 1
    assert comp_cli(["remove", "payer@example.com"]) == 1  # never touches a paying account
    user = account("payer@example.com")
    assert (user.plan_source, user.stripe_subscription_id) == ("stripe", "sub_test")

    # Once the subscription is canceled, comping keeps the customer (invoices) but not the sub.
    set_plan("payer@example.com", plan_status="canceled", plan="free")
    assert comp_cli(["add", "payer@example.com"]) == 0
    user = account("payer@example.com")
    assert (user.plan, user.plan_source, user.stripe_customer_id) == ("pro", "comp", "cus_test")
    assert user.stripe_subscription_id is None


def test_comp_needs_an_account_and_a_command():
    assert comp_cli(["add", "nobody@example.com"]) == 1
    assert comp_cli(["remove", "nobody@example.com"]) == 1
    assert comp_cli([]) == 2
    assert comp_cli(["add"]) == 2


@pytest.mark.parametrize(
    "values",
    [
        {"plan": "gold"},
        {"plan_source": "apple"},
        {"plan_interval": "week"},
        {"plan": "free", "plan_source": "comp"},  # a comp is always Pro
    ],
)
def test_database_rejects_bad_plans(client, signed_in, values):
    signed_in("lifter@example.com")
    with pytest.raises(IntegrityError):
        set_plan("lifter@example.com", **values)


def test_stripe_ids_and_events_are_unique(client, signed_in):
    signed_in("a@example.com")
    signed_in("b@example.com")
    set_plan("a@example.com", stripe_customer_id="cus_1")
    with pytest.raises(IntegrityError):
        set_plan("b@example.com", stripe_customer_id="cus_1")

    with Session(get_engine()) as db:
        db.add(StripeEvent(event_id="evt_1", event_type="checkout.session.completed"))
        db.commit()
        db.add(StripeEvent(event_id="evt_1", event_type="checkout.session.completed"))
        with pytest.raises(IntegrityError):
            db.commit()
