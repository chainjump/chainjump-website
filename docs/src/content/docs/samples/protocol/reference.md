---
title: "Sample: Data reference"
description: Sample reference page demonstrating a JSON example and a field table.
sidebar:
  label: Data reference
  order: 2
---

:::note[Sample page]
This page contains sample content for previewing the docs. The schema and values
are fictional. They do not describe a Chainjump API or contract interface.
:::

## Example record

A reference page can pair a code example with a short explanation of each field.
This JSON document is used only to demonstrate that format.

```json title="sample-record.json"
{
  "id": "sample-swap-001",
  "stage": "example_pending",
  "sourceAsset": "EXAMPLE_A",
  "destinationAsset": "EXAMPLE_B"
}
```

## Example fields

| Field | Type | Meaning in this sample |
| --- | --- | --- |
| `id` | String | Identifies the fictional record |
| `stage` | String | Names its illustrative stage |
| `sourceAsset` | String | Placeholder for one side of the example |
| `destinationAsset` | String | Placeholder for the other side |

## Related explanation

The [lifecycle sample](/samples/protocol/lifecycle/) shows how a conceptual page
can introduce a record before a reference page describes its fields.
