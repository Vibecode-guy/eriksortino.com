# Target architecture

```mermaid
flowchart TD
 H[Human oversight] --> C[Cloud task groups]
 C --> Q[Proposed shared task queue]
 Q --> R[Local model router]
 R --> F[Gemma E4B]
 R --> M[Gemma 12B]
 R --> B[Bonsai 27B]
 R --> D[(SQLite telemetry)]
 D --> V[Monitoring and validation]
 V --> H
```

Cloud groups: Scout, Harvey, Chase, Parker; Hunter, Morgan, Spencer; Sterling, Alex, Quinn. Ten named agents are documented here; exact role mappings require confirmation. Local model files previously reported: 4.26 GB, 7.38 GB and 6.88 GB respectively. File size is not runtime RAM usage. Shared queue and integrated telemetry are target architecture, not verified live connections.
