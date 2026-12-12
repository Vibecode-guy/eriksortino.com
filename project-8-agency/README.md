# Project 8 — Agency
**Hybrid AI workforce orchestration | v0.1.0-alpha | Active development**

A portfolio case study in coordinating cloud AI workflows with resource-constrained local inference on an Apple Silicon M4 Mac mini (16 GB unified memory).

[Interactive demonstration](index.html) · [Roadmap](ROADMAP.md) · [Architecture](ARCHITECTURE.md) · [Interview guide](INTERVIEW.md)

## Status
Cloud task groups and local model setup have been reported in development sessions. Cross-platform synchronization is not yet validated. This public preview uses synthetic data and newly authored reference code, not a verified export of the private runtime. No production performance claims are made.

## Run the reference example
From this directory: `python demo.py` and `python -m unittest test_demo.py`. Python standard library only. The example demonstrates deterministic routing, parameterized SQLite logging and approval gating; it does not call an LLM or submit applications.

## Privacy
No real resumes, credentials, recruiter messages, or private databases are included. Keep live integrations separate from this demonstration.
