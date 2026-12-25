# Reporting a bug

Add a line to [qa/BUG_REGISTER.csv](../qa/BUG_REGISTER.csv) (opens in Excel), or copy this form.

```
Bug ID:            BUG-000
Module:
Title:             what is wrong, in one line
Description:
Preconditions:     account role, data, browser
Steps:             1.  2.  3.
Expected:
Actual:
Severity:          Critical / High / Medium / Low
Priority:          P1 / P2 / P3
Evidence:          screenshot, X-Request-Id, test name
Status:            New
Assigned developer:
Retest result:
```

**Severity:** Critical = data lost or shown to the wrong person, nobody can log in. High = a main function fails. Medium = it works another way. Low = text or look.

**Status:** New, Open, In Progress, Fixed, Ready for Retest, then Closed, or Reopened when the retest fails.

Never put passwords, codes or real documents into a report.
