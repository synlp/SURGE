(() => {
  const schemaRoot = "https://github.com/synlp/SURGE/blob/main/schema/";
  const sampleRoot = "https://github.com/synlp/SURGE/blob/main/data/synthetic_examples/";
  const sampleEvent = "events/synthetic_tech_keynote";
  const previews = {
    records: {
      question: "Which events cover the same dates?",
      fields: [
        ["name", "Stable event ID used in the release folders."],
        ["start_time, end_time", "Boundaries of the event’s observation window."],
        ["available_granularities", "Time intervals released for this event."]
      ],
      excerpt: '{\n  "name": "synthetic_tech_keynote",\n  "available_granularities": ["6H", "12H", "1D"]\n}',
      schema: "event_metadata.md",
      sample: "event_metadata.json"
    },
    time: {
      question: "When did discussion volume peak?",
      fields: [
        ["time", "Start of the observation interval, aligned to UTC."],
        ["count", "Number of observed posts in that interval."]
      ],
      excerpt: "time,count\n2026-03-01T00:00:00,203\n2026-03-02T00:00:00,220\n2026-03-03T00:00:00,308",
      schema: "numerical_ts.md",
      sample: sampleEvent + "_1D/comment_count.csv"
    },
    text: {
      question: "Which threads were sampled during a spike?",
      fields: [
        ["bin_start, bin_end", "Boundaries of the interval represented by one record."],
        ["n_posts_in_bin", "Total observed posts in the interval before sampling."],
        ["main_posts[].replies", "Replies grouped under each selected main post."]
      ],
      excerpt: '{\n  "granularity": "1D",\n  "bin_start": "2026-03-01T00:00:00",\n  "n_posts_in_bin": 203\n}',
      schema: "text_view.md",
      sample: sampleEvent + "_1D/text_view.jsonl"
    },
    graph: {
      question: "How quickly did a post receive a reply?",
      fields: [
        ["edge_type", "Kind of interaction recorded between two posts."],
        ["source_post_id, target_post_id", "IDs of the responding post and the post it answers."],
        ["source_time, target_time", "Posting times for the two ends of the interaction."]
      ],
      excerpt: '{\n  "edge_type": "reply",\n  "source_time": "2026-03-01T01:15:00",\n  "target_time": "2026-03-01T01:00:00"\n}',
      schema: "edges.md",
      sample: sampleEvent + "/edges.jsonl"
    }
  };
  const panel = document.getElementById("layer-preview");
  const buttons = document.querySelectorAll(".layer-toggle");
  const question = document.getElementById("layer-question");
  const fields = document.getElementById("layer-fields");
  let current = null;

  function toggleButton(button, expanded) {
    const label = expanded ? "Hide fields" : "View fields";
    const layer = button.closest("article").querySelector("h3").textContent;
    button.textContent = label;
    button.setAttribute("aria-label", label + " for " + layer);
    button.setAttribute("aria-expanded", String(expanded));
  }

  function closePreview() {
    const trigger = current;
    toggleButton(trigger, false);
    current = null;
    panel.hidden = true;
    trigger.focus();
  }

  function openPreview(button) {
    if (button === current) {
      closePreview();
      return;
    }
    if (current) toggleButton(current, false);
    const preview = previews[button.dataset.layer];
    question.textContent = preview.question;
    fields.replaceChildren();
    for (const [name, meaning] of preview.fields) {
      const term = document.createElement("dt");
      const definition = document.createElement("dd");
      term.textContent = name;
      definition.textContent = meaning;
      fields.append(term, definition);
    }
    document.getElementById("layer-excerpt").textContent = preview.excerpt;
    document.getElementById("layer-schema-link").href = schemaRoot + preview.schema;
    document.getElementById("layer-sample-link").href = sampleRoot + preview.sample;
    current = button;
    toggleButton(button, true);
    panel.hidden = false;
    question.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest" });
  }

  for (const button of buttons) {
    toggleButton(button, false);
    button.hidden = false;
    button.addEventListener("click", () => openPreview(button));
  }
  document.getElementById("layer-close").addEventListener("click", closePreview);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && current && panel.parentElement.contains(event.target)) {
      closePreview();
    }
  });
})();
