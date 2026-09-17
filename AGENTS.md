# Repository instructions

## Tor onion private keys

- Agents are forbidden from reading or printing Tor onion private keys under any circumstances or through any mechanism. This includes direct file access and indirect access through tools, shell commands, scripts, libraries, subprocesses, logs, debuggers, encodings, or other transformations.
- Never inspect, extract, hash, copy, commit, upload, or transmit onion private-key contents, including to model context, external services, or cloud storage. Do not run recursive content searches or archives over the Tor identity directory.
- The onion identity remains local under `/var/lib/tor/chainjump/`, outside this repository and deployment artifacts. Only Tor may manage and use its keys during normal service operation; this does not authorize agents to inspect their contents.
- Reading the public `hostname` file and checking filesystem ownership/permission metadata without opening private-key files are permitted.
