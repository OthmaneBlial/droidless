//! Browser loader only. Decode the local APK with the desktop parsers and
//! pass its unmodified code units and XML to the separate Blood module's host.
use anyhow::{Context, Result, ensure};
use droidless_formats::{apk::Apk, xml};
use serde::Serialize;
use std::{cell::RefCell, collections::BTreeMap};

fn decode(input: &[u8]) -> Result<Vec<u8>> {
    let apk = Apk::parse(input)?;
    ensure!(apk.dex.len() == 1, "web demo requires a single DEX");
    let mut layouts = BTreeMap::new();
    for res in apk.resources.entries.values() {
        if res.name.starts_with("layout/") {
            let path = apk.resources.text(res.id)?;
            layouts.insert(
                res.id,
                xml::parse(apk.files.get(&path).context("missing layout XML")?)?,
            );
        }
    }
    #[derive(Serialize)]
    struct App<'a> {
        activity: &'a str,
        dex: &'a droidless_formats::dex::Dex,
        layouts: BTreeMap<u32, xml::Element>,
    }
    Ok(serde_json::to_vec(&App {
        activity: apk
            .manifest
            .main_activity
            .as_deref()
            .context("missing launcher activity")?,
        dex: &apk.dex[0],
        layouts,
    })?)
}

thread_local! {
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

// JS copies the bytes synchronously before the next call can resize the buffer.
#[unsafe(no_mangle)]
pub extern "C" fn apk_input(size: usize) -> *mut u8 {
    BUFFER.with_borrow_mut(|bytes| {
        if size > 1 << 20 {
            return std::ptr::null_mut();
        }
        bytes.resize(size, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn apk_decode() -> u64 {
    BUFFER.with_borrow_mut(|bytes| {
        *bytes = decode(bytes).unwrap_or_else(|e| format!("{e:#}").into_bytes());
        ((bytes.len() as u64) << 32) | bytes.as_ptr() as u64
    })
}
