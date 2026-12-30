use crate::{
    recovery::RecoveryStore,
    vault::{NoteDocument, SaveOutcome, VaultEngine},
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct Features {
    pub links: BTreeSet<String>,
    pub tasks: Vec<Task>,
    pub tags: String,
    pub revision: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Task {
    pub line: usize,
    pub source: String,
}

impl Features {
    pub fn parse(content: &str) -> Self {
        let mut data = Self::default();
        let mut fence = None;
        for (line, source) in content.lines().enumerate() {
            let text = source.trim_start();
            if text.starts_with("```") || text.starts_with("~~~") {
                if fence == Some(&text[..3]) {
                    fence = None
                } else if fence.is_none() {
                    fence = Some(&text[..3])
                }
                continue;
            }
            if fence.is_some() {
                continue;
            }
            if checkbox(source).is_some() {
                data.tasks.push(Task {
                    line,
                    source: source.into(),
                });
            }
            for part in source.split('`').step_by(2) {
                for link in part.split("[[").skip(1) {
                    if let Some((raw, _)) = link.split_once("]]") {
                        let target = raw.split(['|', '#']).next().unwrap_or("").trim();
                        if !target.is_empty() {
                            data.links.insert(target.to_owned());
                        }
                    }
                }
            }
        }
        data
    }
}

fn checkbox(line: &str) -> Option<usize> {
    let body = line.trim_start();
    let marker = body.as_bytes();
    if matches!(
        marker,
        [
            b'-' | b'+' | b'*',
            b' ',
            b'[',
            b'x' | b'X' | b' ',
            b']',
            b' ' | b'\t',
            ..
        ]
    ) {
        Some(line.len() - body.len() + 3)
    } else {
        None
    }
}

pub fn toggle(
    vault: VaultEngine,
    path: &str,
    line: usize,
    source: &str,
    revision: &str,
) -> Result<NoteDocument, String> {
    let current = vault.read_note(path).map_err(|e| e.to_string())?;
    let stale = "The task changed on disk. Refresh tasks before trying again.";
    if current.revision != revision || current.content.lines().nth(line) != Some(source) {
        return Err(stale.into());
    }
    let start: usize = current
        .content
        .split_inclusive('\n')
        .take(line)
        .map(str::len)
        .sum();
    let offset = start + checkbox(source).ok_or("Invalid checkbox")?;
    let mut next = current.content;
    let mark = if next.as_bytes()[offset] == b' ' {
        "x"
    } else {
        " "
    };
    next.replace_range(offset..offset + 1, mark);
    match RecoveryStore::open(vault)
        .and_then(|s| s.save_note(path, &next, revision))
        .map_err(|e| e.to_string())?
    {
        SaveOutcome::Saved { document, .. } => Ok(document),
        SaveOutcome::Conflict { .. } => Err(stale.into()),
    }
}
