# MultiBody LFO

A modulation source for Max for Live built on real mechanics. Eight physical systems are simulated
in gen~: double, elastic and triple pendulums, three bodies under gravity, coupled pendulum clocks,
a magnetic pendulum, a swinging Atwood machine and bouncing balls. Each one drives three
modulation outputs, and each output can map up to eight Live parameters.

The three outputs measure the same moving system, such as the two arm angles and the reach of a
double pendulum, or the speeds of three orbiting bodies. They move together but never repeat
exactly, and they never run away.

![MultiBody LFO in action](docs/multibody_lfo.gif)

**[Download the device](https://github.com/2Xed/multibody-lfo/releases/latest/download/multibody_lfo.amxd)** · [Releases](https://github.com/2Xed/multibody-lfo/releases) · [How it works](docs/THEORY.md)

## Quick start

1. Drop `multibody_lfo.amxd` on a track in Ableton Live (Max for Live required). It is an audio
   effect, and audio passes through untouched. Place it before the devices it modulates for
   perfect sync.
2. Choose a **System** and set the **Rate**.
3. Click **Map** on an output, then click a parameter in Live. The **≡** tab on the output opens
   all eight of its mappings.

Tested on Ableton Live 12.4.1 (Windows 11): about 1% CPU usage.

## Controls

The device has three sections: **Outputs** (the display and the three output rows), **System**
and **Physics**.

**Outputs**: what the system sends to Live

| Control | What it does |
| :--- | :--- |
| Output row | Number, name of the output in the current system, and its last few seconds |
| ≡ tab | How many of the eight mappings are in use. Click to open them in place of the Physics section; click again, or the × in the list, to close |
| Map · X | Click **Map**, then a Live parameter, to map it; **X** unmaps it |
| Mod / Remote | Modulation (the parameter keeps its own knob) or Remote control (the device takes it over) |
| Polarity | `+/-` swings around the parameter's value, `+` only adds to it |
| Amount · Min / Max | Depth of the modulation, or the range in Remote mode |

**System**: what moves and how fast

| Control | What it does |
| :--- | :--- |
| System | Double · Elastic · Triple · 3 Body · Kuramoto · Magnetic · Atwood · Bounce. Only that system's controls are shown |
| Perpetual | On: no friction, and a little noise keeps the system moving forever. Off: the motion dies out with Damping |
| Rate | How fast the outputs swing, in Hz (0 pauses). With **Sync**, a note value from 1/32 to 32 Bars at Live's tempo, and the system restarts when the transport starts |
| Restart | Starts the system again from its initial position |

**Physics**: the controls of each system and what its three outputs measure

| System | Outputs 1 · 2 · 3 | Controls |
| :--- | :--- | :--- |
| Double | Angle 1 · Angle 2 · Reach | Gravity, Damping, Mass 1-2, Length 1-2 |
| Elastic | Angle 1 · Angle 2 · Stretch | Gravity, Damping, Mass 1-2, Length 1-2, Stiffness |
| Triple | Angle 1 · Angle 2 · Angle 3 | Gravity, Damping, Mass 1-3, Length 1-3 |
| 3 Body | Speed 1 · Speed 2 · Speed 3 | Gravity, Damping, Edge, Mass 1-3, Attractor X / Y, Attraction |
| Kuramoto | Phase 1 · Phase 2 · Phase 3 | Gravity, Length 1-3 (the clocks' periods), Coupling |
| Magnetic | Near 1 · Near 2 · Near 3 | Gravity, Magnet 1-3, Length, Height, Damping |
| Atwood | Swing · Radius · Spin | Gravity, Damping, Mass 1 (swinging), Mass 2 (counterweight), Length (rope) |
| Bounce | Ball 1 · Ball 2 · Ball 3 | Gravity, Drop 1-3, Elasticity, Plate Amp, Plate Freq |

Every output runs from 0 to 1 around 0.5, so a `+/-` mapping swings both ways around the
parameter's value.

## The display

* **Click** to switch between **Scene** (the system itself, with what each output measures drawn
  on top) and **Phase** (output 1 across, output 2 up, output 3 as the width of the trail).
* **Drag** the attractor in 3 Body, or the drop marks in Bounce: the dials follow.
* Red, green and blue are outputs 1, 2 and 3, as in the output rows.
* The arcs show the arm angles in degrees, and the three bars at the bottom show the outputs.

How the engine runs, the output conditioning and the full parameter list are in
**[How it works](docs/THEORY.md)**.

## Credits

* The mapping rows use Ableton's `Abl.Map` and `Abl.MapUi` abstractions, eight at a time inside
  `zs.MultiMap`.
* The physics references (Shinbrot et al., Tufillaro et al., Kuramoto, Holmes, ...) are listed in
  [How it works](docs/THEORY.md#references).

## License

GPL-3.0, see [LICENSE](LICENSE). Contributions are welcome, especially new systems that fit the
same three-output interface and ideas for the gen~ engine.
