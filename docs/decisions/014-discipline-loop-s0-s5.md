# ADR-014 — بستن حلقهٔ انضباط S0–S5

- **وضعیت:** پذیرفته / shipped روی `main`
- **مراجع:** [`../plans/goals-and-loop-closure.md`](../plans/goals-and-loop-closure.md) · [`../product/definition.md`](../product/definition.md) · ADR-008

## خلاصهٔ تصمیم‌های shipped

| مرحله | جوهر |
|---|---|
| S0 | تعریف محصول + طرح + رجیستر اعداد |
| S1 | `ProductEvent` + opt-out + فلگ‌ها |
| S2 | `lengthDays`، معنا، unlogged، مرور هفتگی |
| S2b | حذف بدهی (ADR-009) |
| S3 | Goal / GoalHabit / GoalCheckin + بانک + offline |
| S4 | UI Goals + bank pickers + goal_end |
| S5 | KPI ادمین + undo checkin + docs sync |

S6 جداگانه در ADR-013.
