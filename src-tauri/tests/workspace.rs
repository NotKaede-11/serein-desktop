use serein_lib::{
    attachments::AttachmentStore,
    knowledge,
    recovery::RecoveryStore,
    search::SearchIndex,
    vault::{SaveOutcome, VaultEngine},
};
use std::fs;

#[test]
fn clean_folder_confines_paths_preserves_obsidian_and_handles_links_and_tasks() {
    let base = tempfile::tempdir().unwrap();
    let root = base.path().join("copy");
    fs::create_dir_all(root.join(".obsidian")).unwrap();
    fs::write(root.join(".obsidian/hidden.md"), "keep").unwrap();
    let original="α\r\n[[Target|Read more]] #work\r\n- [ ] item\r\n- [ ] item\r\n```\r\n[[ignored]]\r\n- [ ] fake\r\n```\r\n";
    fs::write(root.join("One.md"), original).unwrap();
    let vault = VaultEngine::from_folder(root.clone(), Some(base.path().join("store"))).unwrap();
    RecoveryStore::open(vault.clone()).unwrap();
    AttachmentStore::open(vault.clone())
        .unwrap()
        .settings()
        .unwrap();
    let index = SearchIndex::open(vault.clone()).unwrap();
    assert_eq!(index.sync().unwrap().indexed_notes, 1);
    let data = index.knowledge().unwrap();
    let meta = &data["One.md"];
    assert_eq!(meta.links.len(), 1);
    assert!(meta.links.contains("Target"));
    assert_eq!(meta.tasks.len(), 2);
    assert_eq!(meta.tags, "work");
    assert!(!root.join(".serein").exists() && !root.join("Attachments").exists());
    for path in [
        "../escape.md",
        "sub/../../escape.md",
        ".SEREIN/index.md",
        "sub/.serein/test.md",
        ".obsidian/hidden.md",
        "name:stream.md",
        "C:/file.md",
    ] {
        assert!(vault.create_note(path, "never").is_err());
        assert!(vault.read_note(path).is_err());
    }
    assert!(knowledge::toggle(vault.clone(), "One.md", 1, "- [ ] item", &meta.revision).is_err());
    let saved =
        knowledge::toggle(vault.clone(), "One.md", 3, "- [ ] item", &meta.revision).unwrap();
    assert_eq!(
        saved.content,
        original.replace("item\r\n- [ ]", "item\r\n- [x]")
    );
    fs::write(root.join("One.md"), "external").unwrap();
    assert!(knowledge::toggle(vault.clone(), "One.md", 2, "- [ ] item", &saved.revision).is_err());
    assert!(matches!(
        vault.save_note("One.md", "mine", &saved.revision).unwrap(),
        SaveOutcome::Conflict { .. }
    ));
    index.update_path("One.md", "modified").unwrap();
    assert!(index.knowledge().unwrap().is_empty());
    assert_eq!(fs::read_to_string(root.join("One.md")).unwrap(), "external");
    assert_eq!(
        fs::read_to_string(root.join(".obsidian/hidden.md")).unwrap(),
        "keep"
    );
}

#[test]
fn recovery_and_index_use_the_selected_storage_only() {
    for external in [false, true] {
        let base = tempfile::tempdir().unwrap();
        let root = base.path().join("copy");
        let cache = base.path().join("store");
        fs::create_dir(&root).unwrap();
        let vault =
            VaultEngine::from_folder(root.clone(), external.then(|| cache.clone())).unwrap();
        RecoveryStore::open(vault.clone()).unwrap();
        let note = vault.create_note("Conflict.md", "previous\r\n").unwrap();
        let saved = vault
            .preserve_disk_and_save("Conflict.md", "next\r\n", &note.revision)
            .unwrap();
        let backup = root.join(&saved.backup_path);
        assert_eq!(fs::read(&backup).unwrap(), b"previous\r\n");
        SearchIndex::open(vault).unwrap().sync().unwrap();
        let data = if external {
            cache.clone()
        } else {
            root.join(".serein")
        };
        assert!(data.join("index.db").is_file());
        assert!(backup
            .canonicalize()
            .unwrap()
            .starts_with(data.join("backups").canonicalize().unwrap()));
        assert!(data.join("backups").is_dir() && data.join("trash").is_dir());
        assert_eq!(root.join(".serein").exists(), !external);
        assert_eq!(cache.exists(), external);
    }
}

#[test]
fn concurrent_watcher_sync_and_backlinks_share_the_same_index() {
    let base = tempfile::tempdir().unwrap();
    let vault = VaultEngine::from_folder(base.path().to_owned(), None).unwrap();
    vault.create_note("Welcome.md", "[[Target]]\r\n").unwrap();
    let start = std::sync::Barrier::new(6);
    std::thread::scope(|scope| {
        for worker in 0..6 {
            let vault = vault.clone();
            let start = &start;
            scope.spawn(move || {
                start.wait();
                for _ in 0..12 {
                    // IPC commands independently open the same database.
                    let index = SearchIndex::open(vault.clone()).unwrap();
                    match worker % 3 {
                        0 => {
                            index.sync().unwrap();
                        }
                        1 => index.update_path("Welcome.md", "modified").unwrap(),
                        _ => {
                            index.search("Target", 5).unwrap();
                        }
                    }
                    let links = index.knowledge().unwrap();
                    if worker % 3 != 2 {
                        assert!(links["Welcome.md"].links.contains("Target"));
                    }
                }
            });
        }
    });
}

#[cfg(windows)]
#[test]
fn junctions_cannot_expose_files_or_recovery_data() {
    let base = tempfile::tempdir().unwrap();
    let root = base.path().join("copy");
    let outside = base.path().join("outside");
    fs::create_dir(&root).unwrap();
    fs::create_dir(&outside).unwrap();
    fs::write(outside.join("outside.md"), "keep").unwrap();
    let store = base.path().join("store");
    let vault = VaultEngine::from_folder(root.clone(), Some(store.clone())).unwrap();
    fs::create_dir_all(&store).unwrap();
    assert!(std::process::Command::new("cmd.exe")
        .args(["/d", "/c", "mklink", "/J"])
        .arg(store.join("backups"))
        .arg(&outside)
        .status()
        .unwrap()
        .success());
    assert!(RecoveryStore::open(vault).is_err());
    for name in ["linked", ".serein"] {
        let status = std::process::Command::new("cmd.exe")
            .args(["/d", "/c", "mklink", "/J"])
            .arg(root.join(name))
            .arg(&outside)
            .status()
            .unwrap();
        assert!(status.success());
        let vault = VaultEngine::from_folder(root.clone(), None);
        if name == ".serein" {
            assert!(vault.is_err());
        } else {
            let v = vault.unwrap();
            assert!(v.list_notes().unwrap().is_empty());
            assert!(v.read_note("linked/outside.md").is_err());
            assert!(v.create_note("linked/new.md", "bad").is_err());
        }
    }
    assert_eq!(
        fs::read_to_string(outside.join("outside.md")).unwrap(),
        "keep"
    );
}
