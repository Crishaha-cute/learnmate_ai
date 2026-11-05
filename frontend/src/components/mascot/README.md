# AnimatedDragon

Reuses `src/assets/welcome-dragon.png` for the reading pose and the existing
`PetArtwork` dragon tile for authentication. The pet sheet has one pose per
species, not animation frames. Assets are neither duplicated nor redrawn.

## Usage

```tsx
<AnimatedDragon animation="welcome" size={340} />
<AnimatedDragon animation="idle" artwork="portrait" size={185} />
<AnimatedDragon animation="studying" size={96} />
<AnimatedDragon animation={earnedReward ? "happy" : "idle"} />
```

The welcome entrance runs once per mount/state change and settles into idle.
Studying adds very small whole-image tilts with pauses. Happy plays one restrained
celebration then settles into idle. Changing `animation` restarts the sequence;
normal parent re-renders do not. To replay the same reaction on consecutive real
events, change a React `key` using the event ID. No quiz/XP events are currently
implemented, so no fabricated reward triggers are connected.

Uniform scale/translation approximates breathing; it does not animate anatomy.
Independent blinking, eye tracking, head movement, waves, expressions, and page
turns require aligned frames or layered eyes, head, arms, wings, and book artwork.
Current animations deliberately do not fake these details. Optional animation
frames are not requested, so absent frame assets cannot break the base pose.

The container reserves its aspect ratio and scales down to available width.
CSS handles animation without frame-by-frame React updates or timers. An
IntersectionObserver pauses offscreen motion; background tabs and focused auth
forms also pause it. Reduced-motion disables all mascot movement and entrance
fades, leaving the artwork fully visible. No added animation dependencies.

Integration: Welcome, Login, Create Account, the Study Materials tips area,
and the active dragon on Dashboard and My Pets. Other selected species keep
their own artwork. Idle uses a visible 6px lift and gentle tilt over 4.8 seconds;
authentication reduces the lift to 2px and pauses on form focus.
Prototype quiz, flashcard, and tutor features do not provide real study events yet.
