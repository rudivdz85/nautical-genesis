---
name: Nautical Genesis
description: A local speech studio that draws how every line was spoken as square notes on a four-line red staff.
colors:
  rubric: "#c4122f"
  rubric-deep: "#a30f27"
  lapis-900: "#14205a"
  lapis-700: "#1e2f7a"
  lapis-300: "#6f80bb"
  lapis-200: "#cbd5ee"
  lapis-100: "#e6ebf7"
  page: "#f5f7fb"
  white: "#ffffff"
  ink: "#14161f"
  muted: "#4b5470"
typography:
  headline:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.333
  title:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.556
  script:
    fontFamily: "Gentium Plus, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.625
  script-list:
    fontFamily: "Gentium Plus, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.556
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  helper:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.429
rounded:
  sm: "0.25rem"
  md: "0.375rem"
  lg: "0.5rem"
  full: "9999px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.25rem"
  "6": "1.5rem"
  "8": "2rem"
  "10": "2.5rem"
components:
  button-primary:
    backgroundColor: "{colors.rubric}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0.5rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.rubric-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.lapis-200}"
    textColor: "{colors.muted}"
  button-plain:
    backgroundColor: "{colors.white}"
    textColor: "{colors.lapis-900}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.875rem"
  button-plain-hover:
    backgroundColor: "{colors.lapis-100}"
  button-quiet:
    textColor: "{colors.lapis-700}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.375rem 0.625rem"
  button-quiet-hover:
    backgroundColor: "{colors.lapis-200}"
  button-icon:
    textColor: "{colors.lapis-700}"
    rounded: "{rounded.md}"
    size: "2.25rem"
  button-icon-hover:
    backgroundColor: "{colors.lapis-200}"
  field:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.75rem"
    width: "100%"
  problem:
    backgroundColor: "{colors.white}"
    textColor: "{colors.rubric-deep}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.75rem"
  nav-link:
    textColor: "{colors.lapis-100}"
    rounded: "{rounded.md}"
    padding: "0.5rem 0.75rem"
  nav-link-hover:
    backgroundColor: "{colors.lapis-900}"
  nav-link-current:
    backgroundColor: "{colors.white}"
    textColor: "{colors.lapis-700}"
    typography: "{typography.label}"
  passage-selected:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "0.75rem"
  voice-form:
    backgroundColor: "{colors.lapis-100}"
    rounded: "{rounded.lg}"
    padding: "1.25rem"
  player-bar:
    backgroundColor: "{colors.lapis-900}"
    textColor: "{colors.white}"
---

# Design System: Nautical Genesis

## Overview

**Creative North Star: "The Sung Line"**

The system borrows from early chant notation: square notes on a four-line red staff, with the words beneath. Each passage of a script carries the real pitch of its current take above its text, so a flat or odd reading can be seen before it is played.

Around that element the interface is a quiet working studio. A deep lapis frame holds navigation and the player, the work sits on a cool near-white page, and the controls sit in a pale lapis panel. Surfaces are flat, type is plain and readable, and red is scarce enough to find at a glance.

Motion is equally sparing. There are two authored moments, the press of a button and the notes of a new take being drawn. Everything else changes instantly.

**Key Characteristics:**
- Real pitch drawn as square notes, at one time scale everywhere
- Lapis frame, cool page, rubric red for action, playback and attention
- Serif for words that will be spoken, sans for the interface
- Flat surfaces separated by tone and thin outlines
- Every state is written in words as well as drawn

### Motion

Motion is implemented with Anime.js 5 (`animejs`). The shared helpers are `press` and `calm` in `web/lib/motion.ts`; the note reveal is in `web/components/staff.tsx`. These are all the motion values in use:

| Name | Property | Duration | Ease | Trigger |
|---|---|---|---|---|
| press | `scale` to 0.97 | 90 ms | `outQuad` | Pointer down on a shared button |
| release | `scale` to 1 | 140 ms | `outQuart` | Pointer up or pointer leave |
| note reveal | clip `width` from 0 | 400 ms | `outQuart` | The passage's take changes to another take |

- All rows of a staff reveal together, without a stagger. Notes already present when the page opens, or when the melody is shown again, do not animate.
- **Reduced motion:** `calm()` reads `prefers-reduced-motion: reduce` each time motion would start. When it matches, no animation is created: buttons do not scale and new notes appear complete. There is no shortened or faded substitute.
- **Playback is not an animation.** The red fill, the elapsed time and the player's position slider are written on every animation frame from the audio clock, with no easing. They keep running under reduced motion.
- **Instant changes:** hover colours, focus outlines, selection, opening panels and page changes have no transition.

**The Pointer Press Rule.** Press feedback answers pointers only. Keyboard presses stay instant.

**The New Take Rule.** The note reveal means a different take is now in use. It never plays as a page entrance.

## Colors

Two pigments from a rubricated manuscript, lapis and red, on a cool near-white page.

### Primary
- **Rubric Red** (`rubric`): the primary button, notes already played, the four staff lines (55% opacity with a take, 30% without), the text caret, and the outline of an error message.
- **Deep Rubric** (`rubric-deep`): the primary button on hover, and the text of errors and flagged passages.

### Secondary
- **Deep Lapis** (`lapis-900`): the player bar, hovered navigation links and plain button text.
- **Lapis** (`lapis-700`): the navigation, quiet and icon buttons, focus outlines, slider fill and the native control accent.
- **Lapis Outline** (`lapis-300`): outlines on fields, plain buttons and the selected passage, and the unfilled part of a slider. At least 3:1 against every surface it sits on.
- **Lapis Rule** (`lapis-200`): list dividers, text selection, hover fills on quiet and icon buttons, the disabled primary button and secondary text in the player bar.
- **Lapis Wash** (`lapis-100`): the delivery panel, the design and clone forms, hover fills on plain buttons and script rows, and navigation text.

### Neutral
- **Cool Page** (`page`): the work area.
- **White** (`white`): fields, plain buttons, the selected passage, the current navigation link and text on red or lapis.
- **Ink** (`ink`): body text, script text, unplayed notes and the strike through an outdated take.
- **Slate** (`muted`): descriptions, durations, ordinary states, helper text and placeholders.

### Named Rules
**The Rubric Rule.** As a fill or as text, red means the primary action, the played part of a line, or something that needs attention. The only other red is the staff's own lines and the text caret. Deleting is not red.

**The Red Stays On Light Rule.** Red is not used on lapis surfaces. Errors in the player bar use Lapis Rule text.

## Typography

**Interface Font:** Atkinson Hyperlegible Next (with system-ui, sans-serif)
**Script Font:** Gentium Plus (with Georgia, serif), weight 400 only

**Character:** A highly legible sans runs the studio; a bookish serif carries the words that will be spoken.

### Hierarchy
- **Headline** (600, 1.5rem, 1.333): page headings and the editable script title.
- **Title** (600, 1.125rem, 1.556): the product name in the navigation. Script names in the scripts list use the same size at weight 400.
- **Script** (400, 1.25rem, 1.625): passage text in the editor.
- **Script in lists** (400, 1.125rem, 1.556): passage text in History.
- **Body** (400, 1rem, 1.5): controls, descriptions and states. Longer explanations are limited to 65ch.
- **Label** (600, 1rem, 1.5): section headings in panels, voice names, the current navigation link and primary buttons. Field labels use regular weight.
- **Helper** (400, 0.875rem, 1.429): hints below fields and the reason export is unavailable.

Interface text uses two weights, 400 and 600. Durations, counts and slider values use tabular figures.

### Named Rules
**The Spoken Words Rule.** Gentium Plus is for script text only. Interface text, including script titles, uses Atkinson Hyperlegible Next.

## Layout

The app fills the viewport height, and the player bar stays along the bottom on every page.

- **From 64rem:** navigation (14rem), script, then the delivery panel (20rem). The script and the panel scroll separately.
- **From 48rem:** navigation is a left column (14rem). Below 64rem the delivery panel follows the script in the same scroll, and the Generate bar stays at the bottom of the window.
- **Below 48rem:** navigation becomes a wrapping row at the top, under the product name.
- **From 40rem:** a passage's state sits on the same line as its voice and length. Below that it takes its own line.

The editor column is at most 48rem wide; the other pages are at most 56rem. Both are centred, with 1.25rem side padding, or 2.5rem from 48rem. Spacing follows a 0.25rem base. Control groups use 0.5rem to 1rem gaps, and panel sections 1.5rem.

Lists are single columns divided by thin Lapis Rule lines, not cards. Passages are the exception: they have no dividers, and only the selected one has a surface.

### Named Rules
**The Still List Rule.** The passage list does not shift while someone types. The line explaining why export is unavailable always keeps its space and is only made invisible, problems appear in the Generate bar instead of above the list, an outdated take stays drawn at its full height, and selection uses an outline that takes no room. A passage may still grow with its own text.

**The Pinned Action Rule.** Generate is in view at every window size and scroll position: at the foot of the delivery panel from 64rem, and in a bar above the player below that.

## Elevation & Depth

The system is flat. There are no drop shadows, blurs or gradients used as decoration. Depth comes from tone: Deep Lapis and Lapis for the frame, Cool Page for the work, Lapis Wash for panels, and White for what can be edited or is selected. Outlines are drawn as 1px rings, so they do not affect layout.

## Shapes

Corners are lightly rounded: 0.375rem on buttons, fields, links and messages, and 0.5rem on the selected passage and the design and clone forms. Panels and bars that meet the window edge are square. Only the two player buttons are fully round.

The square note recurs in the controls: slider thumbs are 14px squares with 2px corners on a 4px track. Icons are drawn on a 24-unit grid at 18px, with a 2-unit stroke and square ends. Play and stop are filled.

## Components

### Staff (signature)
The pitch of a take, drawn as square notes on four-line staffs that wrap like written music.

- **Time:** one column is 0.1 seconds and 11px wide. Silence leaves its columns empty.
- **Pitch:** one step is two semitones and 5px. Pitch is measured from the speaker's median pitch in that take and limited to four steps either way.
- **Geometry:** each row is 48px high, with lines at 9, 19, 29 and 39px. Notes are 8px squares. A 1px stem joins neighbouring notes that differ in pitch.
- **No audio yet:** one empty staff, lines at 30% opacity.
- **Ready:** ink notes, lines at 55% opacity.
- **Playing:** notes turn red from left to right, row by row, with the audio.
- **Outdated:** notes fade to 45% opacity and a 2px ink line strikes through them.
- **Access:** the drawing is hidden from assistive technology. The written state beside it carries the meaning.
- **Hide melody** removes the staffs from the whole script.

**The Fixed Scale Rule.** A note is the same width in every passage and at every window size. Longer takes wrap onto more rows; they are never squeezed to fit, so lengths can be compared by eye.

### Passage
The unit of work: play button, voice name, length and state on one line, then the staff, then the text.

- **At rest:** no surface or outline, 0.75rem padding.
- **Selected:** White surface, 1px Lapis Outline, and the move and delete buttons.
- **Editing text:** a 2px Lapis outline around the whole passage instead of the text box.
- **State text:** Slate for ordinary states. Deep Rubric at weight 600 for words that were not heard clearly or whose pronunciation was guessed.

### Buttons
Compact and plain, with a press that gives slightly under the pointer.

- **Shape:** lightly rounded (0.375rem).
- **Primary:** white on Rubric Red at weight 600. Deep Rubric on hover.
- **Plain:** Deep Lapis on White with a Lapis Outline. Lapis Wash on hover. The default.
- **Quiet:** Lapis text without a surface. Lapis Rule on hover.
- **Icon:** a 2.25rem square with one icon and a spoken label. Lapis Rule on hover.
- **Focus:** a 2px Lapis outline, offset 2px; white on lapis surfaces. It appears instantly.
- **Disabled:** the primary button becomes Slate on Lapis Rule; the others drop to 50% opacity and ignore hover.

**The Says Why Rule.** The Generate button names its count ("Generate 3 passages") and, when disabled, its reason ("All audio is up to date", "2 passages need a voice").

### Fields
- **Style:** White with a 1px inset Lapis Outline, lightly rounded (0.375rem), Slate placeholder and red caret. Labels sit above the field and hints below.
- **Select:** the same field with a drawn Lapis chevron in place of the system arrow.
- **Slider:** Lapis fill on a Lapis Outline track. The name and current value sit above it. On lapis surfaces the fill and thumb are white.
- **File picker:** its button matches the plain button.

**The Honest Controls Rule.** A control the chosen voice does not support is hidden, not disabled. Changing the voice also resets any setting the new voice does not support, so nothing hidden affects the result.

### Problem message
A White box with a 1px Rubric outline and Deep Rubric text, announced as an alert. It sits near the work it concerns; in the editor, above the Generate button.

### Navigation
A Lapis surface with Lapis Wash links. Hover fills a link with Deep Lapis. The current page is a White link with Lapis text at weight 600.

### Player bar
Deep Lapis, at least 4rem high, with a round 2.5rem White play button, the voice name, elapsed time, position slider, total time and stop. It stays in place when idle and reads "Nothing playing". While audio is still being made, a short sentence takes the place of the slider.

## Do's and Don'ts

### Do:
- **Do** keep one red primary button in view per task.
- **Do** write every state in words beside its drawing or colour.
- **Do** set script text in Gentium Plus and everything else in Atkinson Hyperlegible Next.
- **Do** draw notes at 11px per 0.1 seconds and wrap them onto new rows.
- **Do** reserve space for messages that come and go while someone types.
- **Do** check `calm()` before every new animation and skip the animation when it matches.
- **Do** reuse the press, release and note reveal timings before adding another.

### Don't:
- **Don't** use red for deleting, decoration, selection or hover on anything but the primary button.
- **Don't** show a disabled control for something the chosen voice cannot do.
- **Don't** scale or squeeze a staff to fit its container.
- **Don't** animate keyboard presses, focus outlines or hover colours.
- **Don't** add drop shadows to separate surfaces; change the tone or add a 1px outline.
