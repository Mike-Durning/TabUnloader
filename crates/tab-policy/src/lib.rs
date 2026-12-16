//! Policy ABI. Input durations are milliseconds. Negative wait means unscheduled.
/// A false result drops any old clock. Only a loaded background tab can start one.
#[no_mangle]
pub extern "C" fn can_time(complete: u32, active: u32) -> u32 {
    u32::from(complete == 1 && active == 0)
}

#[no_mangle]
pub extern "C" fn timeout(default: u32, site: i32, pinned: u32, protect: u32) -> i32 {
    if site == -1 || pinned != 0 && protect != 0 {
        return -1;
    }
    let minutes = match site {
        1..=1440 => site,
        _ if (1..=1440).contains(&default) => default as i32,
        _ => 1,
    };
    minutes * 60_000
}
#[no_mangle]
pub extern "C" fn delay(age: i32, limit: i32) -> i32 {
    if limit < 0 {
        -1
    } else {
        limit - age.clamp(0, limit)
    }
}
// 0 keep, 1 discard, 2 save then discard. Unknown signals are blockers.
#[no_mangle]
pub extern "C" fn decide(remaining: i32, blocked: u32, edited: u32, restorable: u32) -> u32 {
    if blocked != 0 {
        return 0;
    }
    match (remaining, edited, restorable) {
        (0, 0, _) => 1,
        (0, 1, 1) => 2,
        _ => 0,
    }
}

/// Negative means parked until a protection event or a rule change.
#[no_mangle]
pub extern "C" fn next_wait(age: i32, limit: i32, waiting: u32, wake: u32) -> i32 {
    if waiting != 0 && wake == 0 {
        return -1;
    }
    delay(age, limit)
}

/// Replay completed videos from the beginning. Preserve fractional seconds otherwise.
#[no_mangle]
pub extern "C" fn resume_at(seconds: f64, finished: u32) -> f64 {
    if finished != 0 || !seconds.is_finite() || seconds < 0.0 {
        return 0.0;
    }
    seconds
}

#[cfg(test)]
mod tests {
    #[test]
    fn loading_time_never_counts() {
        for (complete, active) in [(0, 0), (0, 1), (1, 1)] {
            assert_eq!(can_time(complete, active), 0);
        }
        assert_eq!(can_time(1, 0), 1);
        assert_eq!(next_wait(0, 300_000, 0, 0), 300_000);
    }
    #[test]
    fn event_deadlines() {
        assert_eq!(next_wait(90_000, 300_000, 0, 1), 210_000);
        assert_eq!(next_wait(300_000, 300_000, 0, 0), 0);
        assert_eq!(next_wait(360_000, 300_000, 1, 0), -1);
        assert_eq!(next_wait(i32::MAX, 300_000, 1, 0), -1);
        assert_eq!(next_wait(360_000, 300_000, 1, 1), 0);
        assert_eq!(next_wait(360_000, -1, 1, 1), -1);
    }
    #[test]
    fn video_position() {
        assert_eq!(resume_at(483.75, 0), 483.75);
        assert_eq!(resume_at(483.75, 1), 0.0);
        assert_eq!(resume_at(f64::NAN, 0), 0.0);
    }
    use super::*;
    #[test]
    fn defaults() {
        assert_eq!(timeout(5, 0, 1, 0), 300000);
        assert_eq!(timeout(1, 0, 0, 0), 60_000);
        assert_eq!(timeout(0, 0, 0, 0), 60_000)
    }
    #[test]
    fn rules() {
        assert_eq!(timeout(5, -1, 0, 0), -1);
        assert_eq!(timeout(5, 1, 1, 1), -1);
        assert_eq!(timeout(5, 18, 0, 0), 1080000)
    }
    #[test]
    fn boundary() {
        assert_eq!(delay(59999, 60000), 1);
        assert_eq!(delay(60000, 60000), 0);
        assert_eq!(delay(i32::MAX, -1), -1)
    }
    #[test]
    fn draft() {
        assert_eq!(decide(0, 0, 1, 1), 2);
        assert_eq!(decide(0, 0, 1, 0), 0)
    }
    #[test]
    fn blocked() {
        for i in 0..16 {
            assert_eq!(decide(0, 1 << i, 1, 1), 0)
        }
    }
    #[test]
    fn plain() {
        assert_eq!(decide(0, 0, 0, 0), 1);
        assert_eq!(decide(1, 0, 0, 0), 0)
    }
}
