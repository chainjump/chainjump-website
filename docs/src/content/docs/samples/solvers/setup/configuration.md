---
title: "Sample: Solver configuration"
description: Sample solver setup page demonstrating configuration formatting and field explanations.
sidebar:
  label: Configuration
  order: 1
---

:::note[Sample page]
This page contains sample content for previewing the docs. These configuration
keys and values are fictional and do not configure a Chainjump solver. The
production setup guide will be written later.
:::

## Example configuration

A setup guide can introduce a configuration file, then explain its fields.
The example endpoint below is a placeholder.

```toml title="sample-config.toml"
network = "example-network"
rpc_url = "https://rpc.example.invalid"
mode = "sample"
```

## Example fields

| Field | What this sample demonstrates |
| --- | --- |
| `network` | A named environment |
| `rpc_url` | A placeholder endpoint |
| `mode` | An illustrative operating mode |

## Organizing setup instructions

A finished solver guide could separate prerequisites, configuration, startup,
and verification into individual sections. Each section would explain the
expected result before moving to the next step.

Continue to the [monitoring sample](/samples/solvers/operations/monitoring/) to
see how operational examples can be organized with tabs and log excerpts.
