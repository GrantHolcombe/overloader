"""Workouts (a named group of a session's entries) and routines (saved exercise lists in order).

Starting a routine creates an empty workout with its routine_id; entries logged with that
workout_id fill it up, and the app shows what's next from the routine's order.
"""

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update

from app import plans
from app.auth import DB, CurrentUser
from app.models import Exercise, LogEntry, Routine, RoutineExercise, User, Workout
from app.plans import ProUser
from app.schemas import (
    ExerciseOut,
    LogWithExercise,
    RoutineIn,
    RoutineOut,
    RoutineUpdate,
    WorkoutIn,
    WorkoutOut,
    WorkoutUpdate,
)

router = APIRouter(prefix="/api", tags=["workouts"])


# Workouts -------------------------------------------------------------------------------------


def own_workout_or_404(db: DB, user: User, workout_id: int) -> Workout:
    workout = db.get(Workout, workout_id)
    if workout is None or workout.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such workout")
    return workout


def _assign(db: DB, user: User, workout: Workout, entry_ids: list[int]) -> None:
    """Makes exactly these entries (all the user's own) the workout's entries."""
    ids = set(entry_ids)
    found = set(
        db.scalars(select(LogEntry.id).where(LogEntry.user_id == user.id, LogEntry.id.in_(ids)))
    )
    if found != ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such log entry")
    db.execute(
        update(LogEntry)
        .where(LogEntry.workout_id == workout.id, LogEntry.id.not_in(ids))
        .values(workout_id=None)
    )
    if ids:
        # An entry moves here even if it was in another workout.
        db.execute(update(LogEntry).where(LogEntry.id.in_(ids)).values(workout_id=workout.id))


def _workout_out(db: DB, workout: Workout) -> WorkoutOut:
    entries = db.scalars(
        select(LogEntry)
        .where(LogEntry.workout_id == workout.id)
        .order_by(LogEntry.performed_at, LogEntry.id)
    ).all()
    routine = db.get(Routine, workout.routine_id) if workout.routine_id else None
    return WorkoutOut(
        id=workout.id,
        name=workout.name,
        routine_id=workout.routine_id,
        entries=[LogWithExercise.model_validate(e) for e in entries],
        routine_exercises=[ExerciseOut.model_validate(i.exercise) for i in routine.items]
        if routine
        else [],
    )


@router.post("/workouts", status_code=status.HTTP_201_CREATED)
def create_workout(body: WorkoutIn, user: CurrentUser, db: DB) -> WorkoutOut:
    if body.routine_id is not None:
        own_routine_or_404(db, user, body.routine_id)
        if not plans.has_pro(user):
            raise plans.needs_pro("Starting a routine is part of Pro.")
    workout = Workout(user_id=user.id, name=body.name, routine_id=body.routine_id)
    db.add(workout)
    db.flush()
    _assign(db, user, workout, body.entry_ids)
    db.commit()
    return _workout_out(db, workout)


@router.get("/workouts/{workout_id}")
def get_workout(workout_id: int, user: CurrentUser, db: DB) -> WorkoutOut:
    return _workout_out(db, own_workout_or_404(db, user, workout_id))


@router.patch("/workouts/{workout_id}")
def update_workout(workout_id: int, body: WorkoutUpdate, user: CurrentUser, db: DB) -> WorkoutOut:
    workout = own_workout_or_404(db, user, workout_id)
    if body.name is not None:
        workout.name = body.name
    if body.entry_ids is not None:
        _assign(db, user, workout, body.entry_ids)
    db.commit()
    return _workout_out(db, workout)


@router.delete("/workouts/{workout_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout(workout_id: int, user: CurrentUser, db: DB) -> None:
    """Ungroups: the entries stay, they just aren't in a workout any more."""
    db.delete(own_workout_or_404(db, user, workout_id))
    db.commit()


# Routines -------------------------------------------------------------------------------------


def own_routine_or_404(db: DB, user: User, routine_id: int) -> Routine:
    routine = db.get(Routine, routine_id)
    if routine is None or routine.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such routine")
    return routine


def _set_exercises(db: DB, user: User, routine: Routine, exercise_ids: list[int]) -> None:
    """Catalog exercises (not retired) or the user's own custom ones, in this order."""
    rows = {
        e.id: e
        for e in db.scalars(select(Exercise).where(Exercise.id.in_(set(exercise_ids))))
        if e.user_id in (None, user.id)
    }
    if any(i not in rows for i in exercise_ids):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such exercise")
    routine.items.clear()
    db.flush()  # free the positions before reusing them
    routine.items.extend(
        RoutineExercise(position=n, exercise_id=i) for n, i in enumerate(exercise_ids, start=1)
    )


def _routine_out(routine: Routine) -> RoutineOut:
    return RoutineOut(
        id=routine.id,
        name=routine.name,
        exercises=[ExerciseOut.model_validate(i.exercise) for i in routine.items],
    )


@router.get("/routines")
def list_routines(user: CurrentUser, db: DB) -> list[RoutineOut]:
    rows = db.scalars(
        select(Routine).where(Routine.user_id == user.id).order_by(Routine.name, Routine.id)
    )
    return [_routine_out(r) for r in rows]


@router.post("/routines", status_code=status.HTTP_201_CREATED)
def create_routine(body: RoutineIn, user: ProUser, db: DB) -> RoutineOut:
    routine = Routine(user_id=user.id, name=body.name)
    db.add(routine)
    _set_exercises(db, user, routine, body.exercise_ids)
    db.commit()
    db.refresh(routine)
    return _routine_out(routine)


@router.get("/routines/{routine_id}")
def get_routine(routine_id: int, user: CurrentUser, db: DB) -> RoutineOut:
    return _routine_out(own_routine_or_404(db, user, routine_id))


@router.patch("/routines/{routine_id}")
def update_routine(routine_id: int, body: RoutineUpdate, user: ProUser, db: DB) -> RoutineOut:
    routine = own_routine_or_404(db, user, routine_id)
    if body.name is not None:
        routine.name = body.name
    if body.exercise_ids is not None:
        _set_exercises(db, user, routine, body.exercise_ids)
    db.commit()
    db.refresh(routine)
    return _routine_out(routine)


@router.delete("/routines/{routine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_routine(routine_id: int, user: CurrentUser, db: DB) -> None:
    """Workouts started from it keep their entries and name."""
    db.delete(own_routine_or_404(db, user, routine_id))
    db.commit()
