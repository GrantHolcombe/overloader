from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    computed_field,
    model_validator,
)

from app import plans
from app.config import get_settings

Unit = Literal["lb", "kg"]
LogMode = Literal["quick", "sets"]


class CodeRequest(BaseModel):
    email: EmailStr


class CodeVerify(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=12)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    unit: Unit
    log_mode: LogMode
    rest_seconds: int = 120
    beta: bool = False
    experiments: dict[str, str] = {}
    # Free or Pro, and where Pro comes from (stripe or comp). The rest mirrors the Stripe
    # subscription as of the last webhook, for Settings to show.
    plan: Literal["free", "pro"] = "free"
    plan_source: Literal["stripe", "comp"] | None = None
    plan_status: str | None = None
    plan_interval: Literal["month", "year"] | None = None
    plan_renews_at: datetime | None = None
    plan_cancel_at_period_end: bool = False

    @computed_field
    @property
    def pro(self) -> bool:
        """Whether Pro features are on: a Pro plan, or billing not switched on for this account
        yet (everything stays open until then)."""
        return plans.has_pro(self)

    @computed_field
    @property
    def custom_exercise_limit(self) -> int | None:
        """How many custom exercises this account can add and edit; null means no limit."""
        return plans.custom_exercise_limit(self)

    @computed_field
    @property
    def billing_enabled(self) -> bool:
        """Whether this account can buy Pro yet (Stripe set up and the rollout switch on)."""
        return get_settings().billing_enabled(self.email)


class TokenOut(BaseModel):
    token: str
    user: UserOut


class PasskeyCredential(BaseModel):
    """A browser's PublicKeyCredential, as JSON (base64url fields); py_webauthn checks it."""

    model_config = ConfigDict(extra="allow")
    id: str = Field(max_length=1400)
    rawId: str = Field(max_length=1400)  # noqa: N815 (the WebAuthn name)
    type: Literal["public-key"]
    response: dict


class PasskeyRegister(BaseModel):
    credential: PasskeyCredential
    name: str | None = Field(default=None, max_length=200)


class PasskeySignIn(BaseModel):
    credential: PasskeyCredential


class PasskeyRename(BaseModel):
    name: str = Field(max_length=200)


class PasskeyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    backed_up: bool
    created_at: datetime
    last_used_at: datetime | None


class UserUpdate(BaseModel):
    """Settings; omitted fields stay as they are."""

    unit: Unit | None = None
    log_mode: LogMode | None = None
    rest_seconds: Annotated[int, Field(ge=15, le=900)] | None = None
    # Beta users only. Replaces all choices. Ids and variants are short slugs; the app's
    # registry decides what they mean and ignores anything it doesn't know.
    experiments: (
        Annotated[
            dict[
                Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,40}$")],
                Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,40}$")],
            ],
            Field(max_length=20),
        ]
        | None
    ) = None


# The choices for custom exercises and the values catalog/exercises.csv may use, so the app's
# equipment filter stays a short, known list.
EQUIPMENT = ("Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Kettlebell", "Band", "Other")
MUSCLE_GROUPS = (
    "Chest",
    "Back",
    "Legs",
    "Shoulders",
    "Arms",
    "Core",
    "Full body",
    "Cardio",
    "Other",
)
# Exercises in this group log time (duration_seconds), not weight x reps x sets.
CARDIO = "Cardio"
Equipment = Literal[EQUIPMENT]
MuscleGroup = Literal[MUSCLE_GROUPS]


def _clean_name(value: str) -> str:
    name = " ".join(value.split())
    if not name:
        raise ValueError("can't be empty")
    return name


ExerciseName = Annotated[str, Field(max_length=80), AfterValidator(_clean_name)]


class ExerciseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    equipment: str
    muscle_group: str
    custom: bool
    retired: bool


class ExerciseIn(BaseModel):
    name: ExerciseName
    equipment: Equipment
    muscle_group: MuscleGroup


class ExerciseUpdate(BaseModel):
    name: ExerciseName | None = None
    equipment: Equipment | None = None
    muscle_group: MuscleGroup | None = None


Weight = Annotated[Decimal, Field(ge=0, le=5000, max_digits=7, decimal_places=2)]
Reps = Annotated[int, Field(ge=1, le=1000)]
Sets = Annotated[int, Field(ge=1, le=100)]
# Cardio: 1 second to 24 hours.
Duration = Annotated[int, Field(ge=1, le=86_400)]

# Clocks drift; allow a little slack before calling a time "in the future".
FUTURE_SLACK = timedelta(minutes=5)


def _not_future(value: datetime | None) -> datetime | None:
    if value is not None and value > datetime.now(UTC) + FUTURE_SLACK:
        raise ValueError("can't be in the future")
    return value


# Timezone required, so a past date means the same moment whatever the server's zone.
PerformedAt = Annotated[AwareDatetime, AfterValidator(_not_future)]


class SetIn(BaseModel):
    """One set of a per-set entry, in the entry's unit."""

    weight: Weight
    reps: Reps


SetDetails = Annotated[list[SetIn], Field(min_length=1, max_length=100)]


class LogIn(BaseModel):
    """A lift, either quick (weight, reps and sets: every set the same) or per set (set_details,
    from which the summary weight/reps/sets are worked out). Or, for a cardio exercise, just
    duration_seconds."""

    weight: Weight | None = None
    reps: Reps | None = None
    sets: Sets | None = None
    set_details: SetDetails | None = None
    duration_seconds: Duration | None = None
    # Defaults to the user's unit; set it when logging a past entry in another unit.
    unit: Unit | None = None
    # Defaults to now. Set it to log a past workout.
    performed_at: PerformedAt | None = None
    # Optional, picked by the app. Sending the same one again returns the saved entry (200)
    # instead of logging a duplicate, so the offline queue can retry safely.
    client_id: UUID | None = None
    # Optional: adds it to one of the user's workouts (e.g. while following a routine).
    workout_id: int | None = None

    @model_validator(mode="after")
    def _quick_or_per_set(self):
        quick = (self.weight, self.reps, self.sets)
        if self.duration_seconds is not None:
            if self.set_details is not None or any(v is not None for v in quick):
                raise ValueError("cardio logs duration_seconds only, not weight/reps/sets")
            return self
        if self.set_details is not None:
            if any(v is not None for v in quick):
                raise ValueError("send weight/reps/sets or set_details, not both")
        elif any(v is None for v in quick):
            raise ValueError("weight, reps and sets are required (or send set_details)")
        return self


class LogUpdate(BaseModel):
    """Any subset of an entry's fields; omitted fields stay as they are.

    set_details replaces every set (and makes it a per-set entry). Sending weight, reps or sets
    without set_details makes it a quick entry again.
    """

    weight: Weight | None = None
    reps: Reps | None = None
    sets: Sets | None = None
    set_details: SetDetails | None = None
    duration_seconds: Duration | None = None
    unit: Unit | None = None
    performed_at: PerformedAt | None = None

    @model_validator(mode="after")
    def _not_both(self):
        if self.duration_seconds is not None and (
            self.set_details is not None
            or any(v is not None for v in (self.weight, self.reps, self.sets))
        ):
            raise ValueError("cardio logs duration_seconds only, not weight/reps/sets")
        if self.set_details is not None and any(
            v is not None for v in (self.weight, self.reps, self.sets)
        ):
            raise ValueError("send weight/reps/sets or set_details, not both")
        return self


class SetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    weight: float
    reps: int


class LogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    exercise_id: int
    # For a per-set entry, these three summarize set_details: the heaviest set's weight and
    # reps, and how many sets. All three are null for cardio, which has duration_seconds.
    weight: float | None
    unit: Unit
    reps: int | None
    sets: int | None
    duration_seconds: int | None = None
    # Empty for a quick entry (every set the same).
    set_details: list[SetOut]
    performed_at: datetime
    workout_id: int | None = None


class LogWithExercise(LogOut):
    exercise: ExerciseOut


class RecentExercise(BaseModel):
    exercise: ExerciseOut
    last: LogOut


# Workouts and routines ------------------------------------------------------------------------

Name60 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class WorkoutIn(BaseModel):
    """Groups entries (usually one day's) into a workout. Empty is fine: starting a routine makes
    an empty workout that fills up as you log."""

    name: Name60
    entry_ids: Annotated[list[int], Field(max_length=200)] = []
    routine_id: int | None = None


class WorkoutUpdate(BaseModel):
    """Rename, and/or replace which entries belong to it."""

    name: Name60 | None = None
    entry_ids: Annotated[list[int], Field(max_length=200)] | None = None


class WorkoutOut(BaseModel):
    id: int
    name: str
    routine_id: int | None
    # Oldest first, each with its exercise.
    entries: list[LogWithExercise]
    # The routine's exercises in order, when it was started from one (for "next up").
    routine_exercises: list[ExerciseOut] = []


class RoutineIn(BaseModel):
    name: Name60
    exercise_ids: Annotated[list[int], Field(min_length=1, max_length=50)]


class RoutineUpdate(BaseModel):
    name: Name60 | None = None
    exercise_ids: Annotated[list[int], Field(min_length=1, max_length=50)] | None = None


class RoutineOut(BaseModel):
    id: int
    name: str
    exercises: list[ExerciseOut]
