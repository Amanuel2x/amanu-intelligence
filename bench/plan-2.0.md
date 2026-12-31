# Plan for the 2.0 test, written before any of these tasks ran

**Tasks.** `fresh.txt`. SWE-bench Verified tasks from Django 3.0 to 4.2 and SymPy 1.1 to 1.12 that no version of the plugin has run. The official fix passes here and the original code fails. Nobody read them while building 2.0.

**Arms, one attempt each on every task.**
1. `none` Haiku, no plugin
2. `rules` Haiku, the working rules and nothing else
3. `recall` Haiku, recall and the guard, no rules, no brief, no skills
4. `recall+rules`
5. `full` Haiku, all of 2.0, check off
6. `full+check` Haiku, all of 2.0, Sonnet checks and takes over once
7. `sonnet:none` Sonnet, no plugin

One attempt on more tasks tells more than repeats on fewer, so the unit is the task. A run that ends without a cost counts as unsolved and is left out of cost only.

**Main question.** Does 6 solve about as many as 7 for less money per solved task? And does it solve more than 1?
- Win on cost if the 95% interval of the cost per solved task ratio, 6 over 7, is under 1.
- Not worse on solving if the interval of 6 minus 7 stays above minus 8 points. Otherwise say it is not shown.
- More solved than plain Haiku if the interval of 6 minus 1 is above 0.

**Also reported.** False approvals (first version wrong, checker said validated). False rejections (first version right, checker rejected). What the hand-off did to each, fixed, still wrong or broken. Escalation rate. Tool calls, test runs, tokens and time. The ablation, 2 to 5 against 1.

Intervals are paired bootstraps over tasks. Arms 2 to 5 are five looks at small effects, so a single interval that just clears 0 proves little.
Nothing is tuned after this. If 2.0 changes because of these results, these tasks are used up.

**Frozen build.** Commit f63e6eb. Recall is the 1.9.0 one, since the new answers did not help on 60 used tasks.
**Second start.** The first run on 29 December was lost to a restart before anyone read a result. This one runs on one AWS machine with Linux. A run stopped by a service error is started again and is not counted as a miss.
**Tasks that grade here.** 134 of 147. All of them are used. 2026-12-30 12:32.
