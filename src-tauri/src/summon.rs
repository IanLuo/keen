//! Selection-or-empty. The clipboard is not an input.

#[derive(Debug, PartialEq, Eq)]
pub enum SummonChoice {
    Refocus,
    Empty,
    Inject(String),
}

pub fn selection_or_empty(
    selection: &str,
    front_is_keen: bool,
    window_visible: bool,
) -> SummonChoice {
    if front_is_keen && window_visible {
        return SummonChoice::Refocus;
    }
    if front_is_keen || selection.trim().is_empty() {
        return SummonChoice::Empty;
    }
    SummonChoice::Inject(selection.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const DEMO: &str = "Please break it into steps and give examples.";

    #[test]
    fn injects_a_selection() {
        assert_eq!(
            selection_or_empty(DEMO, false, false),
            SummonChoice::Inject(DEMO.to_string())
        );
    }

    #[test]
    fn opens_empty_when_nothing_is_selected() {
        assert_eq!(selection_or_empty("", false, false), SummonChoice::Empty);
        assert_eq!(
            selection_or_empty(" \n\t ", false, true),
            SummonChoice::Empty
        );
    }

    #[test]
    fn does_not_take_a_clipboard() {
        let clipboard = "do not ingest this";
        let choice = selection_or_empty("", false, false);
        assert_eq!(choice, SummonChoice::Empty);
        assert_ne!(choice, SummonChoice::Inject(clipboard.to_string()));
    }

    #[test]
    fn refocuses_when_keen_is_already_visible() {
        assert_eq!(selection_or_empty(DEMO, true, true), SummonChoice::Refocus);
    }
}
