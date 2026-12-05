# How it works

The device replaces the oscillator of an LFO with a numerically integrated mechanical system.
This page describes the engine and the Rate, how the state becomes three modulation signals, then
the display, the mapping, every parameter and how to edit the sources.

[Back to the README](../README.md)

---

## The engine

All the physics runs in one gen~ codebox, `pendulum_engine.gendsp`. Only the selected system is
computed: the other seven cost nothing.

| Stage | Implementation |
| :--- | :--- |
| Clock | About 1500 ticks per second, independent of the sample rate. |
| Step | Each tick advances the simulation by `simrate / 1500` units of simulated time, split into classical RK4 substeps no longer than the system's maximum step (table below), 24 substeps at most. |
| Outputs | Linearly interpolated between ticks, so the modulation is a smooth signal and does not step even at low rates. |
| Pause | `simrate = 0` (Rate at 0) takes no steps: the state, the outputs and the DC trackers hold. |
| Restart | A new Restart value, or a change of system, loads the initial state of the system and clears the output trackers. |
| Safety | After every step the state is clamped to ±80 and angles are wrapped to ±π. A NaN, or any value above 10⁶, restarts the system on the next sample. |

| System | Max step | Initial state |
| :--- | :--- | :--- |
| Double | 0.005 | both arms horizontal, at rest |
| Elastic | 0.004 | both arms out to the right, sloping down, at rest |
| Triple | 0.005 | all three arms horizontal, at rest |
| 3 Body | 0.005 | on the corners of an equilateral triangle, already orbiting |
| Kuramoto | 0.01 | the three clocks a third of a cycle apart |
| Magnetic | 0.002 | the bob pulled out away from the magnets, at rest |
| Atwood | 0.002 | the swinging mass held out sideways, half the rope on each side, at rest |
| Bounce | 0.002 | balls at their drop heights, at rest |

### Rate

Rate sets how fast the outputs swing. At 1 Hz every system swings about once per second with its
default physics, and at 0 it pauses. `rate.js` gets there by running the simulation faster or
slower (`simrate`, the simulated time per second used above), with a reference speed measured
once for each system.

In Sync, the note value is the length of one swing at Live's tempo: at 1 Bar the outputs swing
about once per bar, and they follow tempo changes. The system also restarts from its initial
position whenever Live's transport starts, so every play begins the same way.

---

## Perpetual mode

With **Perpetual** on, damping is off and each system gets a mechanism that keeps it moving
without letting it run away:

1. **Noise**: a small random push at every step, scaled so the result does not depend on the
   Rate. It keeps the systems away from the rest points where an undamped simulation can stall.
2. **Soft limiter** (Double, Elastic, Triple, 3 Body, Magnetic): above a speed worked out from the
   current parameters, a brake that grows with the speed acts as a knee rather than a wall.
3. **Atwood** has no limiter: a regulator pushes or brakes the swinging mass to keep the energy it
   started with.
4. **Kuramoto** gets phase noise only; **Bounce** restarts a ball from its drop height once it
   has lost almost all of its energy.

---

## Output conditioning

Each tick, the three raw outputs $x$ go through:

1. **Slow DC removal**: $d \leftarrow d + a(x - d)$ with $a = \max(\Delta t/100,\ \Delta t/t)$,
   where $\Delta t$ is one tick's step and $t$ the simulated time since the restart. That is a
   running mean from the restart, then an exponential average over 100 units of simulated time.
   The DC holds while paused.
2. **Fixed soft clip**: $y = 0.5 + 0.5\tanh(G(x - d))$, with a fixed gain per system instead of
   an auto-gain, so peaks stay peaks.

| | Double | Elastic | Triple | 3 Body | Kuramoto | Magnetic | Atwood | Bounce |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| $G$ | 1.6 | 1.6 | 1.6 | 0.7 | 1 (linear, no DC) | 3 | 1.6 | 1.2 |

Kuramoto skips both stages: its outputs are already centred sines, sent as they are.
So every output sits around 0.5, and a still system leaves `+/-` mappings at the parameter's own
value.

---

## The display

`visualizer.js` (v8ui) receives the outputs, the system and its coordinates about 30 times per
second, through `[p tap]` (`mc.snapshot~` of the engine's 13 outlets).

* **Scene** shows the system on a dot grid in world units, with what each output measures drawn
  on top: angle arcs with their value in degrees (Double, Elastic, Triple, Atwood Swing), the
  reach circle, springs lit by their stretch, the Kuramoto projections, lines to the magnets
  whose width follows the nearness, the Atwood rope coloured by Radius, and the Bounce gauges
  from the plate to each drop height.
* **Phase** draws a phase portrait: output 1 across, output 2 up, output 3 as the trail's width
  and colour.
* Trails last a fixed amount of simulated time, so they stop at Rate 0 and cover the same stretch
  of motion at any Rate.
* Each system has a fixed frame computed from its parameters (arm lengths, rope, drop heights).
  It only changes when a parameter changes, at a restart or on a change of system. If a body
  leaves the frame, the frame widens up to ×2 (beyond that the body becomes an arrow on the
  edge), and shrinks back after about 10 seconds of motion within it.
* At the top, the system's name and the view, with `II` while paused; at the bottom, three bars
  with the outputs. A restart flashes the display.
* Dragging the 3 Body attractor or the Bounce drop marks moves the dials, which stay
  automatable. The view (Scene / Phase) is a hidden parameter saved with the Live set.

---

## Mapping

Each output feeds a `zs.MultiMap`: eight `Abl.Map` voices in a `poly~`, muted while unmapped.
`Abl.Map` drives the target through `live.modulate~` (Mod: the parameter keeps its own value and
knob, the modulation is added on top) or `live.remote~` (Remote: the device takes the parameter
over, between Min and Max). Polarity `+/-` swings around the parameter's value, `+` only adds to
it.

The output row shows the first mapping. The **≡** tab counts the mappings in use and opens all
eight in place of the Physics section, one output at a time (`lanes.js`, `multimap_place.js`,
`mmhead.js`).

---

## Parameter reference

The Info View in Live describes every control.

### System

| Parameter | Range | Default | Meaning |
| :--- | :--- | :--- | :--- |
| System | Double · Elastic · Triple · 3 Body · Kuramoto · Magnetic · Atwood · Bounce | Double | The system that drives the outputs. Only its controls are shown. |
| Perpetual | Off · On | On | On: no damping, noise and soft limiting keep the system moving forever. |
| Rate | 0 … 20 Hz | 1 Hz | Exponential dial, 1 Hz in the middle. 0 pauses the simulation. |
| Sync Rate | 1/32 … 32 Bars | 1/2 | Note values with triplets and dotted values, following Live's tempo. |
| Sync | Free · Sync | Free | Rate in Hz, or Sync Rate. |
| Restart | button | | Starts the system again from its initial position. |
| View | Scene · Phase | Scene | Display view (set by clicking the display; hidden). |

### Physics

| Parameter | Range | Default | Used by |
| :--- | :--- | :--- | :--- |
| Gravity | −20 … 20 | 5 | All. Negative values pull upward. Kuramoto: sets the natural frequencies. Bounce: always pulls down, only the size counts. |
| Damping | 0 … 2 | 0.5 | Double, Elastic, Triple, 3 Body, Magnetic, Atwood. Ignored with Perpetual on. |
| Mass 1-3 | 0.5 … 10 | 1 | Double and Elastic (1-2), Triple and 3 Body (1-3), Atwood (1 = swinging mass, 2 = counterweight). |
| Length 1-3 | 0.5 … 3 | 1 | Double and Elastic (1-2), Triple and Kuramoto (1-3), Magnetic (1 = pendulum), Atwood (1 = half the rope). |
| Stiffness | 10 … 500 | 150 | Elastic: stiffness of both springs. |
| Edge | Bounce · Wrap · Clip | Bounce | 3 Body: at the edge of the box (the display's frame), Bounce sends a body back, Wrap brings it in from the opposite side, Clip stops it on the edge. |
| Attractor X / Y | −1.5 … 1.5 | 0 | 3 Body: position of the attractor point. |
| Attraction | 0 … 100 % | 0.5 % | 3 Body: pull towards the attractor. At 0 the bodies are free and can be thrown out. |
| Coupling | 0 … 5 | 1 | Kuramoto: how strongly the clocks pull each other into sync. Weak, they drift past each other; strong enough, they lock together. |
| Magnet 1-3 | 0 … 5 | 1 | Magnetic: strength of each magnet. |
| Height | 0.1 … 1 | 0.3 | Magnetic: height of the pendulum above the magnets. Lower gives stronger, more chaotic pulls. |
| Elasticity | 0 … 0.99 | 0.8 | Bounce: speed kept at each bounce. |
| Drop 1-3 | 0.1 … 3 | 1, 1.6, 2.5 | Bounce: height each ball is dropped from, and about the highest it can bounce. |
| Plate Amp | 0 … 0.5 | 0 | Bounce: amplitude of the vibrating plate. |
| Plate Freq | 0.1 … 10 | 2 | Bounce: frequency of the plate, per unit of simulated time. |

---

## Inputs, outputs and files

The device is an audio effect with a stereo pass-through: audio is not processed. The modulation
leaves through `live.modulate~` / `live.remote~`, at signal rate.

```
dials ─────────────────────────────► gen~ pendulum_engine  (≈1500 ticks/s, RK4)
Rate, Sync, tempo (plugsync~) ─► rate.js ─► simrate ─┘   │
                                                         ├─ out 1-3 ─► 3 × zs.MultiMap (8 × Abl.Map) ─► Live parameters
                                                         └─ out 1-13 ─► [p tap] ─► visualizer.js, 3 × lanes.js
```

| File | Role |
| :--- | :--- |
| `multibody_lfo.amxd` | The device, frozen: everything below is embedded. |
| `pendulum_engine.gendsp` | The physics: one gen~ codebox with the eight systems. 13 outlets: outputs 1-3, the system, eight coordinates for the display, the simulated time. |
| `rate.js` | Rate in Hz or note values → `simrate`. |
| `pages.js` | Shows the current system's controls in their groups and cards; makes room for an open mapping list. |
| `visualizer.js` | The display. |
| `lanes.js` | The three output rows and their ≡ tabs. |
| `multimap_place.js`, `mmhead.js` | Open and close the mapping lists; header and legend of the open list. |
| `zs.MultiMap.maxpat`, `Abl.Map.maxpat`, `Abl.MapUi.maxpat`, `getObjectRect.js` | Mapping: eight `Abl.Map` per output. |
| `*.svg` | Icons of the mapping rows. |

### Editing the sources

The device is frozen, so it works on its own. To change it, open it in the Max editor and
unfreeze it: Max then loads the sources from
`Documents/Max 9/Max for Live Devices/multibody_lfo Project/code/`, not from this folder. Copy
any edited file there, then freeze and save the device again. The physics lives only in
`pendulum_engine.gendsp`: edit the codebox there.

---

## Known limits

* The Hz of Rate is nominal: with parameters away from their defaults the system swings faster
  or slower than the dial says, as a real one would.
* The soft clip has a fixed gain, so the most energetic systems spend some time near the edges:
  Double and Triple about a quarter of the time in the top or bottom 5% of the range.
* Sync restarts the system when the transport starts, within about 10 ms, but does not follow
  the song position afterwards: starting from bar 17 begins the motion from the start, not
  where it would be at bar 17. With Perpetual on, the noise also makes two plays drift apart
  after a while, as chaos would anyway.

---

## References

* Shinbrot, T., Grebogi, C., Wisdom, J., & Yorke, J. A. (1992). *Chaos in a double pendulum*.
  American Journal of Physics 60(6), 491-499.
* Levien, R. B., & Tan, S. M. (1993). *Double pendulum: An experiment in chaos*. American Journal
  of Physics 61(11), 1038-1044.
* Aarseth, S. J. (2003). *Gravitational N-Body Simulations: Tools and Algorithms*. Cambridge
  University Press. (Softening of close encounters.)
* Kuramoto, Y. (1984). *Chemical Oscillations, Waves, and Turbulence*. Springer.
* Strogatz, S. H. (2000). *From Kuramoto to Crawford: exploring the onset of synchronization in
  populations of coupled oscillators*. Physica D 143, 1-20.
* Motter, A. E., Gruiz, M., Károlyi, G., & Tél, T. (2013). *Doubly transient chaos: generic form
  of chaos in autonomous dissipative systems*. Physical Review Letters 111, 194101. (The
  magnetic pendulum.)
* Tufillaro, N. B., Abbott, T. A., & Griffiths, D. J. (1984). *Swinging Atwood's machine*.
  American Journal of Physics 52(10), 895-903.
* Holmes, P. J. (1982). *The dynamics of repeated impacts with a sinusoidally vibrating table*.
  Journal of Sound and Vibration 84(2), 173-189.
* Press, W. H., Teukolsky, S. A., Vetterling, W. T., & Flannery, B. P. (2007). *Numerical
  Recipes*, 3rd ed. Cambridge University Press. (Runge-Kutta schemes.)
* Di Scipio, A. (2003). *'Sound is the interface': from interactive to ecosystemic signal
  processing*. Organised Sound 8(3), 269-277.
