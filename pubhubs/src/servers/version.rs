/// PubHubs servers version  (e.g. `"v2.2.0"`), extracted from `PH_VERSION` compile
/// time environmental variable if set, and otherwise from the git repository
/// if available.  Set to `"n/a"` when not available.
pub const VERSION: &str = match std::option_env!("PH_VERSION") {
    Some(version) => version,
    None => git_version::git_version!(args = ["--tags"], fallback = "n/a"),
}; // Note:  Option::unwrap_or_(else) is not const

/// Returns the PubHubs servers version when available.
pub fn version() -> Option<&'static str> {
    if VERSION == "n/a" {
        return None;
    }

    Some(VERSION)
}

/// Attempts to parse `version` as `semver::Version` after stripping off the leading `v`.
///
/// A git-describe suffix is dropped, so a build past a tag equals that tag instead of
/// sorting below it as a pre-release.
pub fn to_semver(version: impl AsRef<str>) -> anyhow::Result<semver::Version> {
    let version = strip_describe_suffix(version.as_ref());

    if version.is_empty() || version[0..1] != *"v" {
        anyhow::bail!("missing leading 'v'");
    }

    Ok(semver::Version::parse(&version[1..])?)
}

/// Strips git-describe's trailing `-<count>-g<hash>` (and optional `-dirty`)
/// from a version string, returning the underlying tag.  Returns the input
/// unchanged when no such suffix is present.
pub fn strip_describe_suffix(v: &str) -> &str {
    let trimmed = v.strip_suffix("-dirty").unwrap_or(v);
    if let Some(g_idx) = trimmed.rfind("-g") {
        let left = &trimmed[..g_idx];
        if let Some(dash_idx) = left.rfind('-') {
            let count = &left[dash_idx + 1..];
            if !count.is_empty() && count.bytes().all(|b| b.is_ascii_digit()) {
                return &left[..dash_idx];
            }
        }
    }
    trimmed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn to_semver_ignores_describe_suffix() {
        let v = |s| to_semver(s).unwrap();

        assert_eq!(v("v3.6.1-1-g69d2c409"), v("v3.6.1"));
        assert_eq!(v("v3.6.1-1-g69d2c409-dirty"), v("v3.6.1"));
        assert_eq!(v("v3.6.2-rc1-5-gabc123"), v("v3.6.2-rc1"));
        assert!(v("v3.6.2-rc0") < v("v3.6.2-rc1"));
        assert!(v("v3.6.2-rc1") < v("v3.6.2"));
    }
}
