use serein_lib::{
    search::SearchIndex,
    vault::{VaultEngine, SYNTHETIC_VAULT_MARKER},
};
use std::{fs, time::Instant};

#[test]
#[ignore = "manual paired performance measurement"]
fn synthetic_index() {
    for count in [1000, 10000] {
        let tmp = tempfile::tempdir().unwrap();
        fs::write(
            tmp.path().join(SYNTHETIC_VAULT_MARKER),
            "serein synthetic vault v1",
        )
        .unwrap();
        let folder = tmp.path().join("Bulk");
        fs::create_dir(&folder).unwrap();
        for i in 0..count {
            fs::write(
                folder.join(format!("Note-{i}.md")),
                format!("# Synthetic {i}\n\nneedle-{i} #bulk\n"),
            )
            .unwrap();
        }
        let index = SearchIndex::open(VaultEngine::open(tmp.path()).unwrap()).unwrap();
        let elapsed = index.rebuild().unwrap();
        assert_eq!(elapsed.indexed_notes, count);
        let mut queries = Vec::new();
        for _ in 0..21 {
            let now = Instant::now();
            let results = index.search("needle-999", 10).unwrap();
            queries.push(now.elapsed().as_micros());
            assert!(
                !results.is_empty()
                    && results
                        .iter()
                        .all(|r| r.relative_path.starts_with("Bulk/Note-999"))
            );
        }
        queries.sort();
        println!(
            "{count} rebuild={}ms sync={}ms search median={}us p95={}us",
            elapsed.duration_ms,
            index.sync().unwrap().duration_ms,
            queries[10],
            queries[19]
        );
    }
}
