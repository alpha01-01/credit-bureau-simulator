"""Acting from the office (P4.7; Document 10, Section 5).

Done when: each context-menu action produces the same recorded action as its 2D screen;
an action outside the player's role is refused from the office as it is in 2D; a game
played partly from the office replays exactly.

The office's menus build their commands with the frontend's ``lib/actions`` (tested
there against the 2D pages); here each command is built as ``lib/actions`` builds it,
from what the floor offers (``acts``), and sent to the same endpoint.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.finance.models import BillStatus, SupplierBill
from apps.simulation import controls, officeacts, places, roles
from apps.simulation.bridge import start_game
from apps.simulation.clock import TICKS_PER_DAY
from apps.simulation.engine import advance
from apps.simulation.fingerprint import differences, fingerprint
from apps.simulation.models import (
    BoardReview,
    DataQualityReview,
    EnquiryJudgement,
    Game,
    PlayerAction,
)
from apps.world.generation import build_world
from apps.world.generation.persist import write_world
from apps.world.models import World
from tests.roles import working_as

HISTORY = 3  # months of records on file, so subscribers have enquiries to sample


@pytest.fixture(autouse=True)
def _storage(settings: Any, tmp_path: Path) -> None:
    settings.STORAGE_ROOT = tmp_path


@pytest.fixture
def world(db: None) -> World:
    g = build_world(81, "small")
    return World.objects.get(
        pk=write_world(g.config, g.people, g.businesses, g.branches, g.result, g.stats)
    )


def _start(world: World, owner: User | None = None) -> Game:
    game = start_game(world, owner=owner, history_months=HISTORY)
    return controls.set_pause_rules(game, [], deadlines=False)


def _client(owner: User) -> APIClient:
    c = APIClient()
    c.force_authenticate(owner)
    return c


# The commands as ``lib/actions`` builds them: (endpoint, body).
def train(employee: str, work_type: str) -> tuple[str, dict[str, Any]]:
    return "/staff/", {"action": "train", "employee": employee, "work_type": work_type}


def approve_bill(number: int) -> tuple[str, dict[str, Any]]:
    return "/finance/bills/", {"action": "approve", "number": number}


def sample_consent(subscriber: str, month: str, size: int) -> tuple[str, dict[str, Any]]:
    return "/compliance/", {"action": "sample", "subscriber": subscriber, "month": month, "size": size}  # fmt: skip


def meet_lender(lender: str) -> tuple[str, dict[str, Any]]:
    return "/sales/", {"action": "meet", "lender": lender}


class Player:
    """One player of one game, from the office or from the 2D screens."""

    def __init__(self, game: Game, client: APIClient) -> None:
        self.game, self.client, self.base = game, client, f"/api/v1/games/{game.pk}"

    def fresh(self) -> Game:
        self.game = Game.objects.get(pk=self.game.pk)
        return self.game

    def get(self, path: str) -> Any:
        found = self.client.get(f"{self.base}{path}")
        assert found.status_code == 200, found.content
        return found.json()

    def send(self, command: tuple[str, dict[str, Any]]) -> Any:
        return self.client.post(f"{self.base}{command[0]}", command[1], format="json")

    def ok(self, command: tuple[str, dict[str, Any]]) -> None:
        sent = self.send(command)
        assert sent.status_code == 200, sent.content

    def acts(self, floor: str) -> dict[str, Any]:
        acts: dict[str, Any] = self.get(f"/office/{floor}/")["acts"]
        return acts

    def as_role(self, role: str) -> None:
        self.game = working_as(self.fresh(), role)


def _play(player: Player, office: bool) -> None:
    """A few days' work: approve a bill, send someone on a course, meet a lender, sample.

    From the office, each command is built from what the floor's menus offer; from the
    2D screens, from what those screens list, picking the same thing.
    """
    p = player
    p.as_role(roles.FINANCE)
    p.ok(("/finance/bills/", {"action": "limit", "amount": "0"}))  # every bill waits
    advance(p.fresh(), 1)  # the month's bills arrive
    if office:
        bill = p.acts("ground")["bills"]["items"][0]["number"]
    else:
        waiting = [b for b in p.get("/finance/bills/")["bills"] if b["status"] == "RECEIVED"]
        bill = min(waiting, key=lambda b: (b["due_date"], b["number"]))["number"]
    p.ok(approve_bill(bill))

    p.as_role(roles.CEO)
    if office:
        floor = p.get("/office/first/")
        person = next(s for s in floor["staff"] if not s.get("managed") and not s.get("visitor"))
        command = train(person["number"], floor["acts"]["training_types"][0])
    else:
        staff = p.get("/staff/")
        person = next(e for e in staff["team"] if e["active"] and not e["away"])
        command = train(person["number"], staff["training_types"][0])
    p.ok(command)

    p.as_role(roles.SALES)
    lender = p.get("/sales/")["prospects"][0]["code"]
    p.ok(("/sales/", {"action": "research", "lender": lender}))
    controls.advance_by(p.fresh(), "day", 3)  # the research is in
    if office:
        command = meet_lender(p.acts("ground")["meetable"]["items"][0]["code"])
    else:
        sales = p.get("/sales/")
        command = meet_lender(next(x["code"] for x in sales["prospects"] if x["research"]))
    p.ok(command)

    p.as_role(roles.COMPLIANCE)
    if office:
        offered = p.acts("second")["sample"]
        s = offered["subscribers"][0]
        command = sample_consent(s["code"], s["month"], offered["size"])
    else:
        # The first subscriber with enquiries, this month's or else last month's.
        screen = p.get("/compliance/")
        this, last = screen["sample_months"][:2]
        code, month = next(
            (s["code"], m)
            for s in screen["subscribers"]
            for m in (this, last)
            if _made(p.game, s["code"], m)
        )
        command = sample_consent(code, month, officeacts.SAMPLE_SIZE)
    p.ok(command)
    controls.advance_by(p.fresh(), "hour")


def _made(game: Game, code: str, month: str) -> bool:
    """Did the subscriber make enquiries in the month (a sample of it is not empty)?"""
    end = date.fromisoformat(month)
    return EnquiryJudgement.objects.filter(
        game=game,
        enquiry__subscriber__subscriber_code=code,
        enquiry__enquired_at__date__gte=end.replace(day=1),
        enquiry__enquired_at__date__lte=end,
    ).exists()


def _log(game: Game) -> list[tuple[int, str, dict[str, Any]]]:
    return [
        (a.tick, a.action_type, a.payload)
        for a in PlayerAction.objects.filter(game=game).order_by("sequence")
    ]


@pytest.mark.django_db(transaction=True)
def test_each_office_action_records_the_same_action_as_its_2d_screen(world: World) -> None:
    owner = User.objects.create_user("player")
    client = _client(owner)
    from_office, from_screens = Player(_start(world, owner), client), Player(_start(world, owner), client)  # fmt: skip
    _play(from_office, office=True)
    _play(from_screens, office=False)
    office, screens = _log(from_office.fresh()), _log(from_screens.fresh())
    taken = [kind for _, kind, _ in office]
    for kind in ("APPROVE_BILL", "TRAIN_EMPLOYEE", "SAMPLE_CONSENT", "MEET_LENDER"):
        assert kind in taken
    assert office == screens
    assert fingerprint(from_office.game) == fingerprint(from_screens.game), differences(
        from_office.game, from_screens.game
    )


@pytest.mark.django_db(transaction=True)
def test_an_action_outside_the_role_is_refused_from_the_office_as_in_2d(world: World) -> None:
    owner = User.objects.create_user("player")
    p = Player(_start(world, owner), _client(owner))
    p.as_role(roles.FINANCE)
    p.ok(("/finance/bills/", {"action": "limit", "amount": "0"}))
    advance(p.fresh(), 1)
    bill = p.acts("ground")["bills"]["items"][0]["number"]
    p.as_role(roles.SALES)
    before = PlayerAction.objects.filter(game=p.game).count()
    from_office = p.send(approve_bill(bill))
    from_screen = p.send(("/finance/bills/", {"action": "approve", "number": bill}))
    assert from_office.status_code == from_screen.status_code == 403
    assert from_office.json() == from_screen.json()
    assert from_office.json()["detail"].startswith("That is for the Head of Finance.")
    assert PlayerAction.objects.filter(game=p.game).count() == before  # nothing recorded
    assert SupplierBill.objects.get(organization=p.game.organization, number=bill).status == (
        BillStatus.RECEIVED
    )
    # The menu still offers it: the office, like the 2D screen, is not where roles are kept.
    assert bill in {b["number"] for b in p.acts("ground")["bills"]["items"]}


@pytest.mark.django_db(transaction=True)
def test_a_game_played_partly_from_the_office_replays_exactly(world: World) -> None:
    owner = User.objects.create_user("player")
    p = Player(_start(world, owner), _client(owner))
    _play(p, office=True)
    controls.advance_by(p.fresh(), "day")  # and on, from the 2D screens' clock
    original = p.fresh()
    copy = controls.replay(original, start_game(world, history_months=HISTORY))
    assert copy.current_tick == original.current_tick
    assert fingerprint(copy) == fingerprint(original), differences(copy, original)


@pytest.mark.django_db(transaction=True)
def test_the_office_joins_the_meetings_being_held(world: World) -> None:
    """The Data Quality Review and a board review, from their rooms, while each is held."""
    owner = User.objects.create_user("player")
    p = Player(_start(world, owner), _client(owner))
    game = p.game
    assert p.acts("first")["meetings"] == [] and p.acts("second")["meetings"] == []
    day_end = game.current_tick - game.current_tick % TICKS_PER_DAY + TICKS_PER_DAY
    DataQualityReview.objects.create(game=game, period=date(2026, 12, 31), tick=day_end)
    at = day_end + places.REVIEW_AFTER[0] - 1  # 10:00 the next morning under way
    Game.objects.filter(pk=game.pk).update(current_tick=at)
    assert p.acts("first")["meetings"] == [
        {
            "room": "TECH_MEETING",
            "kind": places.REVIEW,
            "title": "the Data Quality Review for December 2026",
            "screen": "reviews/2026-12",
        }
    ]
    # The screen it joins is one that opens: its data is at the same address (P4.9).
    opened = p.client.get(f"/api/v1/games/{game.pk}/{p.acts('first')['meetings'][0]['screen']}/")
    assert opened.status_code == 200 and opened.json()["period"] == "2026-12"
    Game.objects.filter(pk=game.pk).update(current_tick=day_end + places.REVIEW_AFTER[-1])
    assert p.acts("first")["meetings"] == []  # 11:00: it is over

    morning = day_end + TICKS_PER_DAY  # a later working day, standing before its 08:00
    BoardReview.objects.create(
        game=game, period=date(2026, 12, 31), tick=morning + 1, confidence=70.0, parts={},
        verdict="CONFIDENT", detail="Fine.",
    )  # fmt: skip
    Game.objects.filter(pk=game.pk).update(current_tick=morning + 1)  # 08:15 under way
    assert p.acts("second")["meetings"] == [
        {
            "room": "BOARDROOM",
            "kind": places.BOARD,
            "title": "the board review of Q4 2026",
            "screen": "health#board",
        }
    ]
    Game.objects.filter(pk=game.pk).update(current_tick=morning + 1 + places.BOARD_TICKS)
    assert p.acts("second")["meetings"] == []
