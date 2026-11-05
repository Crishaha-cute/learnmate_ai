# LearnMate pet poses

30 WebP illustrations extracted from the supplied `Cute Pet Action Sprite Sheet.png`.
No new poses were generated. All illustrations use a transparent 240 × 200 canvas,
a common baseline, and one pixel scale per species across its five poses.
The source is low resolution; soft edge halos and baked-in shadows may remain.
`extraction-preview.jpg` is a contact sheet for asset review only, never a pet image.

Each species has `idle.webp`, `blink.webp`, `happy.webp`, `studying.webp`, and
`play.webp`. Species: cat, dog, fox, dragon, rabbit, owl. None of these pose assets
are missing. Dog happy maps to wag; owl happy maps to think, not a smiling pose.
Cat play maps to stretch; dragon play maps to flight; owl play maps to wings-open.

`AnimatedPet` accepts `species`, `animation`, numeric pixel `size`, and `className`.
It uses occasional idle blink swaps and subtle whole-illustration CSS transforms.
It does not animate individual limbs. Reduced-motion disables automatic blinking
and CSS motion; explicitly requested static poses remain available. Failed action
images fall back to idle, and failed idle images show an accessible placeholder.

Preview every pet/action under My Pet → Animation preview. Play and Feed trigger
play/happy respectively without rewards. The Quizzes page has a labeled fixed
sample question to exercise studying, correct-answer happy, and neutral feedback.
AI quiz generation remains unavailable. Studying is also used in flashcards,
the study assistant, and open study materials.

Additional artwork is needed for detailed tail wagging, wing flapping, walking,
limb motion, page turns, smooth stretches and multi-frame hops, and an actual
happy owl expression. Existing poses are expressions/key poses, not full cycles.

To repeat extraction with Python and Pillow installed:

    python frontend/scripts/extract-pets.py "path/to/Cute Pet Action Sprite Sheet.png"

Run from the repository root. The script also supports a workspace-local Pillow
installation at `.tools/python`. It overwrites only these derived pet assets.
