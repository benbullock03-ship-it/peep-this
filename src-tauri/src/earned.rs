//! Earned cosmetics (AV-115): the milestones that unlock the AV-114 accessories. Nothing is bought, lost or random.

pub const PACKED: &str = "packed";
pub const CLEAR: &str = "clear";
pub const TEN: &str = "ten";
pub const SPOTLESS: &str = "spotless";
pub const ARCHITECT: &str = "architect";
pub const SUPPORTER: &str = "supporter";
/// Tickets closed through `/peep:ticket` (the rhythm counter) that earn `ten`.
pub const TICKETS_FOR_TEN: u32 = 10;

/// The milestone one line of a Peep skill's reply proves: Ducks' clean header, or a Coderot header with mutants and no survivors.
pub fn from_reply_line(line: &str) -> Option<&'static str> {
    let l = line.trim();
    if l.starts_with("peep ducks: 0 loose ends") {
        return Some(CLEAR);
    }
    let parts: Vec<&str> = l.strip_prefix("Coderot: ")?.split(", ").collect();
    let n = |unit: &str| parts.iter().find_map(|p| p.split_once(unit)?.0.trim().parse::<u32>().ok());
    (n(" mutants").is_some_and(|m| m > 0) && n(" survivors") == Some(0)).then_some(SPOTLESS)
}

/// A `/peep:qt` started from Goose health's top pick (`next: /peep:qt <pick>`): an architecture candidate acted on.
pub fn acts_on_candidate(skill: &str, last_skill: Option<&str>, next: Option<&str>) -> bool {
    skill == "qt" && last_skill == Some("goose") && next.is_some_and(|n| n.starts_with("/peep:qt "))
}

/// `.peep/runs` (formats.md §1) shows at least one Pack Up in this repo, made before the widget was watching.
pub fn packed_up_in(runs: &str) -> bool {
    runs.lines().any(|l| l.trim().strip_prefix("packup:").and_then(|n| n.trim().parse::<u32>().ok()).is_some_and(|n| n > 0))
}

/// Appends `id` once; unlocks are never removed. True if it was new.
pub fn add(unlocked: &mut Vec<String>, id: &str) -> bool {
    let new = !unlocked.iter().any(|u| u == id);
    if new {
        unlocked.push(id.into());
    }
    new
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn earned_ducks_unlocks_only_with_nothing_loose() {
        assert_eq!(from_reply_line("peep ducks: 0 loose ends, 0 acted on"), Some(CLEAR));
        assert_eq!(from_reply_line("peep ducks: 3 loose ends, 1 acted on"), None);
        assert_eq!(from_reply_line("peep ducks: 10 loose ends, 0 acted on"), None);
        assert_eq!(from_reply_line("next: clear to proceed"), None);
    }

    #[test]
    fn earned_coderot_unlocks_only_with_mutants_and_no_survivors() {
        assert_eq!(from_reply_line("Coderot: src/state.rs, 24 mutants (cap 30), 0 survivors, HEAD 3049a6d"), Some(SPOTLESS));
        assert_eq!(from_reply_line("Coderot: src/state.rs, 24 mutants (cap 30), 2 survivors, HEAD 3049a6d"), None);
        assert_eq!(from_reply_line("Coderot: src/state.rs, 0 mutants (cap 30), 0 survivors, HEAD 3049a6d"), None, "nothing rotted proves nothing");
        assert_eq!(from_reply_line("Coderot: src/state.rs, 24 mutants (cap 30), 10 survivors, HEAD 3049a6d"), None);
    }

    #[test]
    fn earned_architect_needs_qt_straight_after_goose_top_pick() {
        assert!(acts_on_candidate("qt", Some("goose"), Some("/peep:qt shallow-store")));
        assert!(!acts_on_candidate("qt", Some("sneak"), Some("/peep:qt picked-variant")), "a Sneak Peep pick is not a candidate");
        assert!(!acts_on_candidate("qt", Some("goose"), Some("clear to proceed")));
        assert!(!acts_on_candidate("ticket", Some("goose"), Some("/peep:qt shallow-store")));
        assert!(!acts_on_candidate("qt", None, None));
    }

    #[test]
    fn earned_pack_up_counts_from_peep_runs() {
        assert!(packed_up_in("ducks: 2\npackup: 1\n"));
        assert!(!packed_up_in("ducks: 2\npackup: 0\n"));
        assert!(!packed_up_in("packup.note: x\nwidget.offer: 2026-11-16"));
        assert!(!packed_up_in(""));
    }

    #[test]
    fn earned_add_is_once_and_keeps_order() {
        let mut u = vec![];
        assert!(add(&mut u, TEN));
        assert!(add(&mut u, PACKED));
        assert!(!add(&mut u, TEN));
        assert_eq!(u, [TEN, PACKED]);
    }
}
