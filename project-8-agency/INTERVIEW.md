# Interview guide
**30-second pitch:** I am building a hybrid AI orchestration system to explore how specialized agents can coordinate research and decision-support workflows with local models on affordable hardware. My focus is operational reliability, resource constraints, measurable performance and human oversight.

**Why hybrid?** Cloud workflows support research and coordination; local inference offers an opportunity to control costs and keep selected processing local. Actual privacy depends on the data flow.

**Why SQLite?** A lightweight embedded relational store is appropriate for a single-machine prototype. Parameterized queries and structured event records support reproducible reporting. The public reference implementation demonstrates this; verify the private schema before describing it as identical.

**Hardest problem:** Model weights, context and runtime overhead compete for unified memory. A model file fitting on disk does not guarantee inference fits in RAM.

**What is working?** Explain the installed models and cloud task groups from firsthand experience. Show the synthetic demo separately. Do not claim integrated autonomous operation until tested.

**Other projects:** Keep original numbering. Project 1: LA service analytics; Project 2: NYC taxi analytics; Project 3: AV fleet command center; Project 8: Agency. Confirm current implementation status for each before interviews.
