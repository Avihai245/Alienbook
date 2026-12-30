// What every game is, in plain words. `line` is what you do, on the card. The three steps are shown before you play:
// how you score, what to do, and what ends the round.
export type HowTo = { line: string; goal: string; act: string; end: string; keys?: string };
const h = (line: string, goal: string, act: string, end: string, keys?: string): HowTo => ({ line, goal, act, end, keys });
const STEER = "← → or A D", SPACE = "Space", NUM = "1 2 3";

export const HOW: Record<string, HowTo> = {
  // Reflex
  dodge_meteor: h("Fly between falling rocks", "Stay alive. Every second adds points.", "Slide left and right to dodge the rocks.", "One hit ends the round.", STEER),
  dodge_laser: h("Dodge the red laser beams", "Stay alive. Every second adds points.", "Slide into the gaps between the lasers.", "One laser ends the round.", STEER),
  dodge_swarm: h("Slip through a swarm of drones", "Stay alive. Every second adds points.", "The drones sway. Slide to the open space.", "One touch ends the round.", STEER),
  dodge_spike: h("Dodge the falling crystals", "Stay alive. Every second adds points.", "Slide left and right between the crystals.", "One crystal ends the round.", STEER),
  catch_stardust: h("Catch gold stars in a bowl", "Each star you catch is a point.", "Slide the bowl under the stars.", "Purple spikes cost a life. You have three.", STEER),
  catch_crystal: h("Catch the blue diamonds", "Each diamond you catch is a point.", "Slide the bowl under the diamonds.", "Purple spikes cost a life. You have three.", STEER),
  catch_orb: h("Catch the green orbs", "Each green orb you catch is a point.", "Slide the bowl under the orbs.", "Purple spikes cost a life. You have three.", STEER),
  catch_heart: h("Catch hearts, skip broken ones", "Each whole heart you catch is a point.", "Slide the bowl under the pink hearts.", "Broken hearts cost a life. You have three.", STEER),
  flap_drift: h("Tap to fly through the gaps", "Each gap you pass is a point.", "Tap to rise. Let go to fall.", "Touching a pillar ends the round.", SPACE),
  flap_pulse: h("Float a saucer through the gaps", "Each gap you pass is a point.", "Tap softly to rise. Let go to sink.", "Touching a pillar ends the round.", SPACE),
  flap_dart: h("The fast one: thread the gaps", "Each gap you pass is a point.", "Quick taps to rise. It falls fast.", "Touching a pillar ends the round.", SPACE),
  snake: h("Eat stars and grow longer", "Each star is 10 points and makes you longer.", "Swipe, or tap where you want to turn.", "Hitting a wall or yourself ends the round.", "Arrow keys"),
  breaker: h("Bounce the ball, break the bricks", "Each brick is worth points. Clear them all for a bonus.", "Slide the white paddle under the ball.", "Dropping the ball costs a life. You have three.", STEER),
  runner: h("Steer through an asteroid field", "Stay alive. Every second adds points.", "Slide the rocket left and right.", "One asteroid ends the round.", STEER),
  pong_cosmic: h("Table tennis against a rival", "A return is 1 point. Beating the rival is 5.", "Slide your paddle at the bottom to the ball.", "Missing the ball ends the round.", STEER),
  pong_twin: h("Table tennis with two balls", "A return is 1 point. Beating the rival is 5.", "Keep both balls in play with your paddle.", "Missing either ball ends the round.", STEER),
  // Focus
  signal: h("Stop the marker in the middle", "Up to 3 points a round, for ten rounds.", "Tap when the marker is in the lit band.", "It gets faster every round.", SPACE),
  flame_gaze: h("Watch a candle, tap when it changes", "Each change you catch is a point.", "Keep looking at the flame. Tap when it turns blue or gets small.", "Tapping too early, or missing it, costs a life. You have three.", SPACE),
  wide_gaze: h("See the centre and the edge at once", "Each flash you read right is a point.", "Look at the middle. Then say what was there, and where the light was.", "A wrong answer costs a life. You have three."),
  hidden_current: h("Find which way the dots flow", "Each right direction is a point.", "Most dots drift one way. Tap that side.", "A wrong side costs a life. You have three.", "Arrow keys"),
  star_keeper: h("Follow your stars as they move", "Each round you keep them all is a point.", "Remember the gold stars, follow them, then tap them.", "A wrong star costs a life. You have three."),
  stack_light: h("Stack the blocks into a tower", "Each block you land is a point.", "Tap when the moving block is right above the tower.", "What hangs over is cut off. Miss it all and it ends.", SPACE),
  stack_sacred: h("A faster tower to stack", "Each block you land is a point.", "Tap when the moving block is right above the tower.", "What hangs over is cut off. Miss it all and it ends.", SPACE),
  whack_orb: h("Tap blue orbs, never red spikes", "Each blue orb is a point.", "Tap the orbs before their ring runs out.", "A red spike or a missed orb costs a life. You have three."),
  whack_fly: h("Tap the fireflies before they go", "Each firefly is a point.", "Tap it before the ring around it runs out.", "A missed firefly costs a life. You have three."),
  whack_eye: h("Tap open eyes, leave closed ones", "Each open eye is a point.", "Tap open eyes before their ring runs out.", "A closed red eye or a missed one costs a life. You have three."),
  whack_bubble: h("Pop bubbles before they fade", "Each bubble is a point.", "Tap it before the ring around it runs out.", "A missed bubble costs a life. You have three."),
  stroop: h("Tap the color, not the word", "Each right color is a point and adds time.", "The word may say red but be painted green. Tap green.", "Three mistakes or no time left ends the round.", "1 2 3 4"),
  odd_hue: h("Find the tile with another color", "Each one you find is a point.", "One tile is a different color. Tap it.", "A wrong tile or no time left ends the round."),
  odd_shape: h("Find the shape with six sides", "Each one you find is a point.", "All have five sides but one. Tap that one.", "A wrong shape or no time left ends the round."),
  odd_fine: h("Find the slightly lighter tile", "Each one you find is a point.", "One tile is a little lighter. Tap it.", "A wrong tile or no time left ends the round."),
  orbit_pins: h("Shoot pins into a spinning ball", "Each pin you land is a point.", "Tap to shoot when there is a gap.", "Hitting another pin ends the round.", SPACE),
  orbit_core: h("Pins again, but it turns back", "Each pin you land is a point.", "Tap to shoot into a gap. The spin changes direction.", "Hitting another pin ends the round.", SPACE),
  pulse: h("Tap when the ring hits the circle", "Good is 1 point. Perfect is 2.", "The ring shrinks. Tap as it meets the circle.", "Off the beat costs a life. You have three.", SPACE),
  // Speed
  shoot_defender: h("Shoot the saucers coming down", "Each saucer is a point.", "Your rocket shoots by itself. Slide it under them.", "One that lands costs a life. You have three.", STEER),
  shoot_nova: h("Shoot spiky suns, faster", "Each one you hit is a point.", "Your rocket shoots by itself. Slide it under them.", "One that lands costs a life. You have three.", STEER),
  shoot_orbital: h("Shoot crabs that sway", "Each crab is a point.", "They swing side to side. Aim ahead of them.", "One that lands costs a life. You have three.", STEER),
  shoot_comet: h("Shoot comets before they land", "Each comet is a point.", "Your rocket shoots by itself. Slide it under them.", "One that lands costs a life. You have three.", STEER),
  hop_light: h("Jump over the red spikes", "The further you run, the more points.", "Tap to jump just before a spike.", "Touching a spike ends the round.", SPACE),
  hop_flip: h("Flip between floor and ceiling", "The further you run, the more points.", "Tap to flip to the other side, away from the spikes.", "Touching a spike ends the round.", SPACE),
  hop_neon: h("Short, quick jumps over blocks", "The further you run, the more points.", "Tap to jump just before a block.", "Touching a block ends the round.", SPACE),
  chase_orb: h("Collect stars, escape the hunters", "Each star is a point.", "Drag or point where you want to go.", "Red hunters follow you. One touch ends the round.", "Arrow keys"),
  chase_void: h("Collect stars among bouncing spikes", "Each star is a point.", "Drag or point where you want to go.", "Touching a purple spike ends the round.", "Arrow keys"),
  gonogo: h("Tap the star, leave the red one", "Each right choice is a point.", "Star: tap at once. Red spike: keep still.", "One wrong tap or a late one ends the round.", SPACE),
  // Memory
  match: h("Find the pairs of cards", "Find all eight pairs in as few moves as you can.", "Turn over two cards at a time. Remember where they were.", "There is no clock. Fewer moves is better."),
  trivia: h("Guess the star family from a clue", "One point for each right answer, out of eight.", "Read the clue, then tap a name.", "There is no clock. Take your time."),
  echo: h("Repeat the pattern of lights", "Each pattern you repeat is a point.", "Watch the pads light up, then tap them in the same order.", "One wrong pad ends the round.", "Arrow keys"),
  nback: h("Same card as the last one?", "Each match you catch is a point.", "Tap MATCH when the card is the same as the one before.", "Three mistakes end the round.", SPACE),
  nback2: h("Same square as two steps ago?", "Each match you catch is a point.", "Keep the last two squares in mind. Tap MATCH when it repeats.", "A wrong tap or a missed match costs a life. You have three.", SPACE),
  dualnback: h("Remember a square and a letter", "Each right match is a point.", "Compare with two steps ago. Tap SQUARE, LETTER or both.", "A mistake costs a life. You have three.", "A and L"),
  recall_grid: h("Remember which squares lit up", "Each round you finish is a point.", "Watch the lit squares, then tap the same ones.", "One wrong square ends the round."),
  recall_stars: h("Remember which stars lit up", "Each round you finish is a point.", "Watch the gold stars, then tap the same ones.", "One wrong star ends the round."),
  recall_mirror: h("Tap the pattern as in a mirror", "Each round you finish is a point.", "Watch the squares, then tap them left and right swapped.", "One wrong square ends the round."),
  span: h("Remember a row of digits", "Each row you repeat is a point.", "Watch the digits, then type them in order.", "One wrong digit ends the round.", "0 to 9"),
  span_rev: h("Repeat the digits backwards", "Each row you repeat is a point.", "Watch the digits, then type them from last to first.", "One wrong digit ends the round.", "0 to 9"),
  // Logic
  merge: h("Join equal numbers, make bigger ones", "Each join adds its number to your score.", "Swipe to push all tiles. Equal tiles join.", "A full board with no moves ends the round.", "Arrow keys"),
  math_surge: h("Quick plus and minus", "Each right answer is a point.", "Work it out and tap the answer.", "A wrong answer or no time left ends the round.", NUM),
  math_mind: h("Quick times tables", "Each right answer is a point.", "Work it out and tap the answer.", "A wrong answer or no time left ends the round.", NUM),
  sequence: h("Guess the next number", "Each right answer is a point.", "Find the rule in the row, then tap what comes next.", "A wrong answer or no time left ends the round.", NUM),
  rotate: h("Find the same shape, turned", "Each right answer is a point.", "One is only turned. The others are flipped.", "A wrong answer or no time left ends the round.", NUM),
  // Rhythm
  lanes_beats: h("Tap the notes on the beat", "The closer to the line, the more points.", "Tap a lane when its note reaches the ring.", "Eight missed notes end the round.", "D F J K"),
  lanes_bowl: h("A slow tune on singing bowls", "The closer to the line, the more points.", "Tap a lane when its note reaches the ring.", "Eight missed notes end the round.", "F G H"),
  lanes_pulse: h("The fast rhythm game", "The closer to the line, the more points.", "Tap a lane when its note reaches the ring.", "Eight missed notes end the round.", "D F J K"),
  // Intuition
  symbol_sense: h("Guess the symbol on a hidden card", "Each right guess is a point, out of 25.", "Trust your first feeling and tap a symbol.", "There is no clock. Chance alone gives about 5.", "1 to 5"),
  inner_clock: h("Feel the seconds, no clock", "Up to 100 points a round, for five rounds.", "Tap to begin. Tap again when you feel the time has passed.", "The closer you are, the more points.", SPACE),
};

/** Skills: the color of the cover, and what the skill is in plain words. */
export const SKILLS: Record<string, { color: string; ink: string; line: string; cover: string }> = {
  Memory: { color: "#2743F0", ink: "#fff", line: "Remember and repeat", cover: "echo" },
  Focus: { color: "#B9E417", ink: "#0b0e0a", line: "Look closely, stay calm", cover: "flame_gaze" },
  Reflex: { color: "#FF4F2B", ink: "#1a0500", line: "Dodge, catch, react", cover: "dodge_meteor" },
  Speed: { color: "#FFB01F", ink: "#1c1000", line: "Fast and arcade", cover: "shoot_defender" },
  Logic: { color: "#EDE6D3", ink: "#1b1710", line: "Numbers and patterns", cover: "merge" },
  Rhythm: { color: "#FF4A97", ink: "#20000f", line: "Play on the beat", cover: "lanes_beats" },
  Intuition: { color: "#5A2BD8", ink: "#fff", line: "Trust your feeling", cover: "symbol_sense" },
};
export const coverSrc = (key: string) => `/games/${key}.webp`;

/** Black or white, whichever reads better on this colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#101014" : "#ffffff";
}
