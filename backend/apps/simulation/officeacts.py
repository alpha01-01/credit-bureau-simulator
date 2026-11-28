"""Acting from the office: what each object's menu can offer (P4.7; Document 05, 5.3).

The office's menus offer actions the 2D screens already have. Each one is sent to the
same endpoint as its 2D screen, with the same request body (the frontend builds both
from ``lib/actions``), so it is recorded in the action log as the same player action,
replays exactly, and is refused outside the player's role just as in 2D (P3.1). This
module gives only what a menu needs to know to offer an action: nothing is stored here.

ASSUMPTION A-096 (the office's menus and its meetings):

* **A person** on the payroll: open their record (the staff screen, at their row);
  send them on a training course, in any work type, when they are not away already;
  open the work item they are working on.
* **Finance's desk**: approve each bill awaiting approval.
* **Compliance's desk**: start a consent sample of 25 enquiries (the consent screen's
  first choice) for each subscriber not suspended, of this month's enquiries, or last
  month's while it has none yet this month; a subscriber with neither is not offered.
* **Sales**: arrange a meeting with each lender whose research is in and with no
  meeting arranged: a Sales meeting (P3.9, A-094), the one meeting the player starts.
* **Meetings** (Phase 4 plan, Section 7, item 4, the owner's choice): the office starts
  and joins the meetings the game already has, with no meeting system of its own.
  While the Data Quality Review or a board review is held, its room's menu joins it
  (opens its screen); Sales meetings are arranged as above.
* **Assigning a work item** is not offered: no 2D screen has it. Staff take items from
  the queue themselves (P2.9), and assigning would be new gameplay.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from django.db.models.functions import TruncMonth

from apps.commercial.models import Subscriber
from apps.finance.models import BillStatus, SupplierBill
from apps.world.models import Lender
from apps.world.provider_files import month_end as period_end

from . import building, duties, executive, hr, places
from .clock import previous_month_end
from .models import DataQualityReview, EnquiryJudgement, Game, LenderResearch

MOST_ITEMS = 8  # a menu stays short; the 2D screen has the rest
SAMPLE_SIZE = 25  # the consent screen's own first choice


def bills(game: Game) -> list[dict[str, Any]]:
    """The bills awaiting approval, oldest first."""
    return [
        {"number": b.number, "supplier": b.supplier_name, "amount": str(b.amount)}
        for b in SupplierBill.objects.filter(
            organization=game.organization, status=BillStatus.RECEIVED
        ).order_by("due_date", "number")[:MOST_ITEMS]
    ]


def sample(game: Game, today: date) -> dict[str, Any]:
    """Who Compliance can sample from the office, and which month of their enquiries."""
    tick = game.current_tick
    this = period_end(today.year, today.month)
    last = previous_month_end(this)
    made: dict[str, set[date]] = {}
    found = (
        EnquiryJudgement.objects.filter(
            game=game, enquiry__enquired_at__date__gte=last.replace(day=1)
        )
        .annotate(month=TruncMonth("enquiry__enquired_at"))
        .values_list("enquiry__subscriber__subscriber_code", "month")
        .order_by()
        .distinct()
    )
    for code, at in found:
        made.setdefault(code, set()).add(period_end(at.year, at.month))
    offered = []
    for s in Subscriber.objects.filter(organization=game.organization).order_by("subscriber_code"):
        months = made.get(s.subscriber_code, set())
        month = this if this in months else last if last in months else None
        if month is None or duties.subscriber_suspended(game, s.subscriber_code, tick):
            continue
        offered.append({"code": s.subscriber_code, "name": s.subscriber_name, "month": month})
    return {"size": SAMPLE_SIZE, "subscribers": offered[:MOST_ITEMS]}


def meetable(game: Game, today: date) -> list[dict[str, Any]]:
    """The lenders Sales can arrange a meeting with: research in, no meeting ahead."""
    ready = [
        r.lender_code
        for r in LenderResearch.objects.filter(game=game, ready_on__lte=today).order_by(
            "lender_code"
        )
        if r.meeting_on is None or r.meeting_on < today
    ]
    names = dict(
        Lender.objects.filter(world=game.world, code__in=ready).values_list("code", "name")
    )
    return [{"code": c, "name": names.get(c, c)} for c in ready[:MOST_ITEMS]]


def _review(game: Game) -> DataQualityReview | None:
    """The Data Quality Review being held now, if one is (A-091)."""
    if places.after_hours(game):
        return None
    tick = game.current_tick + 1
    after = places.REVIEW_AFTER
    if places.slot(tick) not in range(after.start - 1, after.stop - 1):
        return None
    return (
        DataQualityReview.objects.filter(
            game=game, tick__gte=tick - after[-1], tick__lte=tick - after[0]
        )
        .order_by("-tick")
        .first()
    )


def meetings(game: Game, here: building.Floor) -> list[dict[str, Any]]:
    """The meetings held now in this floor's rooms, to join from the office."""
    codes = {r.code for r in here.rooms}
    found = []
    review = _review(game)
    room = building.room_for_place(game, places.MEETING_ROOM)
    if review is not None and room is not None and room[1].code in codes:
        found.append(
            {
                "room": room[1].code,
                "kind": places.REVIEW,
                "title": f"the Data Quality Review for {review.period:%B %Y}",
                "screen": f"reviews/{review.period.isoformat()}",
            }
        )
    board = executive.in_session(game)
    room = building.room_for_place(game, places.BOARDROOM)
    if board is not None and room is not None and room[1].code in codes:
        found.append(
            {
                "room": room[1].code,
                "kind": places.BOARD,
                "title": f"the board review of {executive._quarter(board.period)}",
                "screen": "health#board",
            }
        )
    return found


def _room(game: Game, here: building.Floor, department: str) -> str | None:
    """The room on this floor where a department has its desks, if it is on this floor."""
    found = building.desk_room(game, department)
    return found[1].code if found is not None and found[0].code == here.code else None


def acts(game: Game, here: building.Floor, today: date) -> dict[str, Any]:
    """What this floor's menus can offer now, each at the room it belongs to."""
    shown: dict[str, Any] = {
        "training_types": [str(t) for t in hr.WORK_TYPES],
        "meetings": meetings(game, here),
    }
    if (room := _room(game, here, "FINANCE")) is not None:
        shown["bills"] = {"room": room, "items": bills(game)}
    if (room := _room(game, here, "COMPLIANCE")) is not None:
        shown["sample"] = {"room": room, **sample(game, today)}
    if (room := _room(game, here, "SALES")) is not None:
        shown["meetable"] = {"room": room, "items": meetable(game, today)}
    return shown
