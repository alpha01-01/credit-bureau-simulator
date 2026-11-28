"""The office grows (P4.8; Document 10, Section 4).

Done when: a startup's office matches the space it rents at every step from founding;
when no desk is free, hiring is refused in 2D, and the office shows why.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.finance.events import balance
from apps.finance.ledger import PREPAID_RENT, RENT
from apps.finance.models import BillStatus, SupplierBill
from apps.org.models import Employee
from apps.simulation import board, building, controls, executive, finance_dept, scenarios, startup
from apps.simulation.bridge import start_game
from apps.simulation.clock import TICKS_PER_DAY
from apps.simulation.fingerprint import differences, fingerprint
from apps.simulation.models import Game, Notice, PlayerAction
from apps.world.generation import build_world
from apps.world.generation.persist import write_world
from apps.world.models import World
from tests.roles import working_as


@pytest.fixture(autouse=True)
def _storage(settings: Any, tmp_path: Path) -> None:
    settings.STORAGE_ROOT = tmp_path


@pytest.fixture
def world(db: None) -> World:
    g = build_world(81, "small")
    return World.objects.get(
        pk=write_world(g.config, g.people, g.businesses, g.branches, g.result, g.stats)
    )


class Founder:
    """A startup's founder, who sees and does everything through the API."""

    def __init__(self, world: World, scenario: str = scenarios.STARTUP, months: int = 0) -> None:
        owner = User.objects.create_user(f"founder-{scenario}")
        game = start_game(world, owner=owner, scenario=scenario, history_months=months)
        self.pk = controls.set_pause_rules(game, [], deadlines=False).pk
        self.client = APIClient()
        self.client.force_authenticate(owner)

    @property
    def game(self) -> Game:
        return Game.objects.get(pk=self.pk)

    def get(self, path: str) -> Any:
        found = self.client.get(f"/api/v1/games/{self.pk}{path}")
        assert found.status_code == 200, found.content
        return found.json()

    def rent(self, code: str) -> Any:
        return self.client.post(
            f"/api/v1/games/{self.pk}/startup/", {"action": "rent_office", "office": code},
            format="json",
        )  # fmt: skip

    def today(self) -> date:
        return controls.state(self.game).now.date()

    def pay_the_landlord(self) -> None:
        """Approve what waits, and play until the landlord has been paid."""
        for number in SupplierBill.objects.filter(
            organization=self.game.organization, status=BillStatus.RECEIVED
        ).values_list("number", flat=True):
            controls.approve_bill(self.game, number)
        for _ in range(15):
            if startup.why_no_move(self.game) is None:
                return
            controls.advance_by(self.game, "day")
        pytest.fail(f"The landlord was not paid: {startup.why_no_move(self.game)}")

    def fill(self, desks: int) -> None:
        """Staff at ``desks`` desks altogether."""
        org = self.game.organization
        have = Employee.objects.filter(organization=org, is_active=True).count()
        Employee.objects.bulk_create(
            Employee(
                organization=org, employee_number=f"T{n:04d}", first_name="Esi",
                last_name=f"Mensah {n}", job_title="Data Officer", skills={}, morale=0.7,
                monthly_salary=Decimal("4000.00"), hired_on=self.game.clock_start,
            )
            for n in range(have, desks)
        )  # fmt: skip


def _desk_floor(f: Founder) -> tuple[dict[str, Any], dict[str, Any]]:
    """The floor the bureau's hires sit on, and their room."""
    found = building.desk_room(f.game, "DATA_OPERATIONS")
    assert found is not None
    floor = f.get(f"/office/{found[0].code}/")
    return floor, next(r for r in floor["rooms"] if r["code"] == found[1].code)


@pytest.mark.django_db(transaction=True)
def test_a_startups_office_matches_what_it_rents_at_every_step_and_replays(world: World) -> None:
    f = Founder(world)
    none = f.get("/office/")
    assert none["no_office"] and none["floors"] == []

    for code in ("SMALL", "STANDARD", "BUILDING"):
        rented = startup.OFFICES[code]
        sent = f.rent(code)
        assert sent.status_code == 200, sent.content
        assert sent.json()["office"] == code and sent.json()["desks_free"] == rented.desks
        shown = f.get("/office/")
        assert shown["name"] == rented.name and not shown["no_office"]
        assert [(x["code"], [r["code"] for r in x["rooms"]]) for x in shown["floors"]] == [
            (x.code, [r.code for r in x.rooms]) for x in building.STARTUP_OFFICES[code]
        ]
        for x in shown["floors"]:
            f.get(f"/office/{x['code']}/")  # every floor it has can be drawn
        floor, room = _desk_floor(f)
        assert floor["capacity"] == {
            "room": room["code"],
            "desks": rented.desks,
            "free": rented.desks,
            "why_no_hire": None,
            "can_move": code != "BUILDING",
        }
        # The open-plan office draws each desk it rents; the building, some of its room.
        assert room["desks"] == (6 if code == "BUILDING" else rented.desks)
        if code != "BUILDING":
            assert f.client.get(f"/api/v1/games/{f.pk}/office/first/").status_code == 404
            f.pay_the_landlord()
    assert [x["code"] for x in f.get("/office/")["floors"]] == ["ground", "first", "second"]
    assert f.client.get(f"/api/v1/games/{f.pk}/office/office/").status_code == 404

    original = f.game
    moves = PlayerAction.objects.filter(game=original, action_type="RENT_OFFICE")
    assert [a.payload["office"] for a in moves.order_by("sequence")] == list(startup.OFFICES)
    copy = controls.replay(original, start_game(world, scenario=scenarios.STARTUP))
    assert copy.organization.office == "BUILDING"
    assert fingerprint(copy) == fingerprint(original), differences(copy, original)


@pytest.mark.django_db(transaction=True)
def test_moving_gives_up_the_old_advance_and_rent_follows_the_new_office(world: World) -> None:
    f = Founder(world)
    assert f.rent("SMALL").status_code == 200
    unpaid = f.rent("STANDARD")  # the first landlord is still owed
    assert unpaid.status_code == 400
    assert unpaid.json()["detail"] == f.get("/startup/")["why_no_move"]
    assert f.game.organization.office == "SMALL"
    f.pay_the_landlord()

    org = f.game.organization
    left, expensed = balance(org, PREPAID_RENT), balance(org, RENT)
    assert left > 0
    assert Decimal(f.get("/startup/")["rent_given_up"]) == left
    assert f.rent("STANDARD").status_code == 200
    org = f.game.organization
    assert org.office_since == f.today()
    lease = (
        SupplierBill.objects.filter(organization=org, supplier_code=finance_dept.LANDLORD[0])
        .order_by("-number")
        .first()
    )
    assert lease is not None
    assert balance(org, RENT) == expensed + left  # the old advance is spent
    assert balance(org, PREPAID_RENT) == lease.amount  # only the new one is left
    monthly = finance_dept.monthly_rent(f.game)
    assert monthly == (lease.amount / 12).quantize(Decimal("0.01"))
    notice = Notice.objects.get(game=f.game, kind="OFFICE_MOVED")
    assert f"GHS {left:,.2f}" in notice.detail

    # Refusing the new lease never brings back the old office's smaller rent.
    controls.reject_bill(f.game, lease.number)
    assert finance_dept.monthly_rent(f.game) == startup.OFFICES["STANDARD"].monthly_rent


@pytest.mark.django_db(transaction=True)
def test_a_move_is_only_to_a_larger_office_by_a_startups_chief_executive(world: World) -> None:
    f = Founder(world)
    assert f.rent("STANDARD").status_code == 200
    f.pay_the_landlord()
    before = PlayerAction.objects.filter(game=f.game).count()
    for code in ("SMALL", "STANDARD", "PALACE"):
        assert f.rent(code).status_code == 400
    assert PlayerAction.objects.filter(game=f.game).count() == before
    working_as(f.game, "FINANCE")
    assert f.rent("BUILDING").status_code == 403
    assert f.game.organization.office == "STANDARD"

    established = Founder(world, scenarios.ESTABLISHED, months=1)
    assert established.rent("BUILDING").status_code == 400
    assert established.get("/startup/")["larger"] == []
    # The established bureau starts in the full building.
    assert [x["code"] for x in established.get("/office/")["floors"]] == [
        "ground", "first", "second",
    ]  # fmt: skip


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize(
    ("scenario", "office", "advice"),
    [
        (scenarios.STARTUP, "SMALL", ": move to a larger office to hire more"),
        (scenarios.STARTUP, "BUILDING", ""),
        (scenarios.ESTABLISHED, "STANDARD", ""),
    ],
)
def test_a_full_office_refuses_a_hire_and_shows_why(
    world: World, scenario: str, office: str, advice: str
) -> None:
    f = Founder(world, scenario, months=0 if scenario == scenarios.STARTUP else 1)
    if scenario == scenarios.STARTUP:
        assert f.rent(office).status_code == 200
    desks = startup.OFFICES[office].desks

    f.fill(desks - 1)  # one desk left: it is drawn, and it is room to hire
    floor, room = _desk_floor(f)
    assert floor["capacity"]["free"] == 1 and floor["capacity"]["why_no_hire"] is None
    assert room["desks"] - len([s for s in floor["staff"] if s["desk"] == room["code"]]) == 1

    candidate = f.get("/staff/")["candidates"][0]["number"]
    f.fill(desks)
    refused = f.client.post(
        f"/api/v1/games/{f.pk}/staff/", {"action": "hire", "candidate": candidate}, format="json"
    )
    assert refused.status_code == 400
    why = f"Every desk in the office is taken ({desks}){advice}"
    assert refused.json()["detail"] == why
    floor, room = _desk_floor(f)
    assert floor["capacity"]["why_no_hire"] == why  # the office's reason is the refusal's
    assert floor["capacity"]["can_move"] == bool(advice)
    assert room["desks"] == desks == len([s for s in floor["staff"] if s["desk"] == room["code"]])

    if advice:  # a larger office makes room
        f.pay_the_landlord()
        assert f.rent("STANDARD").status_code == 200
        assert f.get("/startup/")["why_no_hire"] is None
        floor, _ = _desk_floor(f)
        assert floor["capacity"]["why_no_hire"] is None and floor["capacity"]["free"] > 0


@pytest.mark.django_db(transaction=True)
def test_a_startups_boardroom_waits_for_the_end_of_its_first_year(world: World) -> None:
    f = Founder(world)
    assert f.rent("BUILDING").status_code == 200
    game = f.game
    due = executive.board(game, f.today())["next_on"]
    assert board.reviews_on(game, due)
    assert (due - game.clock_start).days > 365
    assert f"{due:%B %Y}" in next(
        r["summary"] for r in f.get("/office/second/")["rooms"] if r["code"] == "BOARDROOM"
    )
    assert game.current_tick < TICKS_PER_DAY
