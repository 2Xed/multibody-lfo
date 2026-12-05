# How it works

The device replaces the oscillator of an LFO with a numerically integrated mechanical system.
This page describes the engine, the equations of the eight systems as implemented, how the state
becomes three modulation signals, then the display, the mapping, every parameter and how to edit
the sources.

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
| Double | 0.005 | both arms horizontal (θ₁ = θ₂ = π/2), at rest |
| Elastic | 0.004 | r₁ = (L₁, −0.5), r₂ = (L₁ + L₂, −1), at rest |
| Triple | 0.005 | all three arms horizontal, at rest |
| 3 Body | 0.005 | Lagrange's equilateral configuration on the unit circle, tangential velocities |
| Kuramoto | 0.01 | phases 0, 2π/3, −2π/3 |
| Magnetic | 0.002 | bob at (1.5, 0.6), at rest |
| Atwood | 0.002 | r = L₁, θ = π/2, at rest |
| Bounce | 0.002 | balls at their drop heights, at rest |

### Rate

`rate.js` turns the Rate control into `simrate`, the simulated time per second:

$$\text{simrate} = \frac{f}{f_{ref}(\text{system})}, \qquad f = \text{Rate (Hz)} \quad\text{or}\quad f = \frac{\text{BPM}}{60 \cdot \text{beats(note value)}}$$

$f_{ref}$ is how fast each system's outputs swing at `simrate = 1` with the default parameters,
measured on the engine (median zero crossings of the three outputs, Perpetual on, 360 s of
simulated time):

| Double | Elastic | Triple | 3 Body | Kuramoto | Magnetic | Atwood | Bounce |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 0.413 | 0.475 | 0.446 | 1.886 | 0.356 | 0.678 | 0.344 | 0.574 |

So 1 Hz means about one swing per second with the default physics in every system. The Hz value
is nominal: longer arms, weaker gravity or heavier masses slow the system down, as they would in
the real one. `simrate` is capped at 60. In Sync mode the tempo comes from `plugsync~`, polled every
10 ms, so the rate follows tempo changes, and the system restarts from its initial position
whenever Live's transport starts. Every play therefore begins the same way.

---

## The eight systems

Common notation: $g$ Gravity, $m_i$ Mass, $L_i$ Length, $b$ Damping (forced to 0 when Perpetual
is on), $\xi$ the Perpetual noise. Each section gives the equations as implemented and what the
three outputs measure, before the conditioning described further down.

### 0 · Double pendulum

State $[\theta_1, \theta_2, \omega_1, \omega_2]$, angles from the vertical. With
$\delta = \theta_1 - \theta_2$ and $D = 2m_1 + m_2 - m_2\cos 2\delta$:

$$\dot\omega_1 = \frac{-g(2m_1+m_2)\sin\theta_1 - m_2 g\sin(\theta_1 - 2\theta_2) - 2\sin\delta\, m_2\left(\omega_2^2 L_2 + \omega_1^2 L_1\cos\delta\right)}{L_1 D} - b\,\omega_1 + \xi_1$$

$$\dot\omega_2 = \frac{2\sin\delta\left(\omega_1^2 L_1(m_1+m_2) + g(m_1+m_2)\cos\theta_1 + \omega_2^2 L_2 m_2\cos\delta\right)}{L_2 D} - b\,\omega_2 + \xi_2$$

Outputs: **Angle 1** $\sin\theta_1$, **Angle 2** $\sin\theta_2$, **Reach**
$2\lVert\mathbf{r}_{tip}\rVert / (L_1 + L_2)$, the distance of the tip from the pivot (high =
arms stretched out, low = folded).

### 1 · Elastic double pendulum

Cartesian state $[\mathbf{r}_1, \mathbf{r}_2, \mathbf{v}_1, \mathbf{v}_2]$. The rods are springs of
stiffness $k$ (Stiffness) and rest lengths $L_1, L_2$. With $\mathbf{e} = \mathbf{r}_2 - \mathbf{r}_1$,
$F_1 = -k(\lVert\mathbf{r}_1\rVert - L_1)$ and $F_2 = -k(\lVert\mathbf{e}\rVert - L_2)$:

$$\mathbf{a}_1 = \frac{F_1\hat{\mathbf{r}}_1 - F_2\hat{\mathbf{e}}}{m_1} - g\,\hat{\mathbf{y}} - b\,\mathbf{v}_1 + \boldsymbol\xi, \qquad \mathbf{a}_2 = \frac{F_2\hat{\mathbf{e}}}{m_2} - g\,\hat{\mathbf{y}} - b\,\mathbf{v}_2 + \boldsymbol\xi$$

Both lengths are floored at 0.01 so the unit vectors stay defined. Outputs: **Angle 1** and
**Angle 2**, the sines of the two segments' angles from the vertical; **Stretch**
$2.5\left(\frac{\lVert\mathbf{r}_1\rVert - L_1}{L_1} + \frac{\lVert\mathbf{e}\rVert - L_2}{L_2}\right)$,
how far the two springs are stretched.

### 2 · Triple pendulum

State $[\theta_1, \theta_2, \theta_3, \omega_1, \omega_2, \omega_3]$, in the Lagrangian form
$\mathbf{M}(\boldsymbol\theta)\,\dot{\boldsymbol\omega} = \mathbf{R}(\boldsymbol\theta, \boldsymbol\omega)$:

$$\mathbf{M} = \begin{bmatrix} (m_1{+}m_2{+}m_3)L_1^2 & (m_2{+}m_3)L_1L_2\cos\theta_{12} & m_3L_1L_3\cos\theta_{13} \\ \cdot & (m_2{+}m_3)L_2^2 & m_3L_2L_3\cos\theta_{23} \\ \cdot & \cdot & m_3L_3^2 \end{bmatrix}$$

$$R_1 = -(m_1{+}m_2{+}m_3)\,gL_1\sin\theta_1 - (m_2{+}m_3)L_1L_2\,\omega_2^2\sin\theta_{12} - m_3L_1L_3\,\omega_3^2\sin\theta_{13}$$

$$R_2 = -(m_2{+}m_3)\,gL_2\sin\theta_2 + (m_2{+}m_3)L_1L_2\,\omega_1^2\sin\theta_{12} - m_3L_2L_3\,\omega_3^2\sin\theta_{23}$$

$$R_3 = -m_3 gL_3\sin\theta_3 + m_3L_1L_3\,\omega_1^2\sin\theta_{13} + m_3L_2L_3\,\omega_2^2\sin\theta_{23}$$

with $\theta_{ij} = \theta_i - \theta_j$. $\mathbf{M}$ is inverted with Cramer's rule, with
$\lvert\det\mathbf{M}\rvert$ floored at $10^{-4}$; damping and noise are added to each
$\dot\omega_i$. Outputs: **Angle 1-3**, $\sin\theta_i$.

### 3 · Three bodies

Three bodies in the plane under softened Newtonian gravity, with $G = 5g$ and a softening of 0.5,
plus a spring of stiffness $k_{att}$ (Attraction / 10) towards the attractor point
$\mathbf{a}$ (Attractor X / Y):

$$\ddot{\mathbf{r}}_i = \sum_{j \ne i} \frac{G\,m_j(\mathbf{r}_j - \mathbf{r}_i)}{\left(\lVert\mathbf{r}_j - \mathbf{r}_i\rVert^2 + 0.5\right)^{3/2}} - k_{att}(\mathbf{r}_i - \mathbf{a}) - \frac{b\,\dot{\mathbf{r}}_i}{m_i} + \boldsymbol\xi$$

The softening removes the singularity of close encounters. With Attraction at 0 the bodies are
free and can be thrown out; raising it keeps them in bounded, orbit-like motion. Here damping is
divided by the mass, unlike in the other systems.

The bodies live in a box of half side 1.85, the frame of the display. **Edge** sets what happens
at its border: **Bounce** mirrors the body back with the same speed, **Wrap** makes the box a
torus (a body leaving on one side comes back on the other, and distances, attractor included,
are measured the short way round), **Clip** stops the body on the edge and lets it slide.
Outputs: **Speed 1-3**, the speed of each body. Speeds are positive and impulsive: they peak at
close passages and fall between them.

### 4 · Kuramoto

Three pendulum clocks, each reduced to its phase $\varphi_i$, pulling each other into sync
(Kuramoto's model). The natural frequencies are those of pendulums of length $L_i$:

$$\dot\varphi_i = \omega_i + \frac{K}{3}\sum_{j \ne i}\sin(\varphi_j - \varphi_i) + \xi_i, \qquad \omega_i = \operatorname{sign}(g)\sqrt{\lvert g\rvert / L_i}$$

$K$ is Coupling. Below a critical coupling the clocks drift past each other; above it they lock
to a common frequency with fixed phase differences. In Perpetual a small phase noise keeps the
locking imperfect. Outputs: **Phase 1-3**, $\sin\varphi_i$, three sine-like waves whose
relationships come and go with the sync. The display also shows the order parameter, the
average of the three phases as a vector.

### 5 · Magnetic pendulum

A pendulum bob $\mathbf{r}$ swinging over three magnets $\mathbf{p}_i$ on the unit circle (top,
lower left, lower right), at height $h$ (Height) above them, with strengths $s_i$ (Magnet 1-3):

$$\ddot{\mathbf{r}} = -\frac{g}{L_1}\,\mathbf{r} + \sum_i \frac{s_i(\mathbf{p}_i - \mathbf{r})}{\left(\lVert\mathbf{p}_i - \mathbf{r}\rVert^2 + h^2\right)^{3/2}} - b\,\dot{\mathbf{r}} + \boldsymbol\xi$$

A soft wall at radius 2.5 (stiffness 40) keeps the bob over the magnets. Lower heights give
stronger, more chaotic pulls; the magnet where the bob settles depends sensitively on where it
starts. Outputs: **Near 1-3**, $1 / (1 + 4\lVert\mathbf{p}_i - \mathbf{r}\rVert^2)$, how close
the bob is to each magnet.

### 6 · Swinging Atwood machine

A small mass $m_1$ swings on a rope that runs over two pulleys to a counterweight $m_2$ hanging
straight down (Tufillaro, Abbott and Griffiths). The state is the swinging side's length $r$ and
angle $\theta$, with $\mu = m_2 / m_1$ and a rope of total length $2L_1$:

$$\ddot r = \frac{r\dot\theta^2 - \mu g + g\cos\theta}{1 + \mu} - b\,\dot r, \qquad \ddot\theta = \frac{-2\dot r\dot\theta - g\sin\theta}{r} - b\,\dot\theta$$

$r$ bounces elastically between 10% and 95% of the rope, the two pulleys. Outputs: **Swing**
$\sin\theta$; **Radius** $2r/(2L_1) - 1$, how much rope is on the swinging side; **Spin**
$r\dot\theta / \sqrt{2(\lvert g\rvert + 0.5)\,2L_1}$, the tangential speed of the swinging mass.

### 7 · Bouncing balls

Three balls fall under gravity (always downwards, $\lvert g\rvert \ge 0.1$) onto a plate that
vibrates as $y_p = A\sin(2\pi f t)$ (Plate Amp, Plate Freq). At each impact the velocity relative
to the plate is reversed and scaled by the restitution $e$ (Elasticity); a ball that bounces
back slower than gravity can lift it in two substeps comes to rest on the plate. On a vibrating plate the balls can gain energy at every
bounce (Fermi acceleration): an energy regulator brakes any ball that would rise above its drop
height $d_i$ (Drop 1-3),

$$\epsilon_i = \frac{\tfrac12 u_i^2 + g\,y_i}{g\,d_i} - 1, \qquad \dot u_i \mathrel{-}= 3\,\epsilon_i u_i \quad\text{when } \epsilon_i > 0$$

so lowering a Drop brings its ball down. Outputs: **Ball 1-3**, $2(y_i - y_p)/d_i - 1$, each
ball's height above the plate relative to its drop height.

---

## Perpetual mode

With **Perpetual** on, damping is off and each system gets a mechanism that keeps it moving
without letting it run away. Most of them are scaled to a characteristic velocity $v_c$, computed
from the current parameters and capped at 68 (below the ±80 clamp):

| System | $v_c$ | Above $v_c$ |
| :--- | :--- | :--- |
| Double, Triple | $3.5\sqrt{(\lvert g\rvert + 2)/L_{min}}$ | braking $0.15\,\omega$ (Double), $0.1\,\omega$ (Triple) |
| Elastic | $\sqrt{k/m_{min}} + \sqrt{(\lvert g\rvert + 1)(L_1 + L_2)}$ | braking $0.2\,v$ |
| 3 Body | $1.3\sqrt{(5\lvert g\rvert + 2)\,m_{max}}$ | braking $0.3\,v/m$ |
| Magnetic | $1.5\sqrt{\lvert g/L_1\rvert} + \sqrt{2 s_{max}/h}$ | braking $0.2\,v$ |

1. **Noise**: a random force of amplitude $0.0018\,v_c/\sqrt{h}$ per step ($0.0054$ for 3
   Body), scaled with the step so the result does not depend on the Rate. It keeps the systems
   away from the rest points where an undamped simulation can stall.
2. **Soft limiter**: above $v_c$, a braking term proportional to the velocity acts as a knee
   rather than a wall.
3. **Atwood** has no limiter: a regulator pushes (or brakes) along the velocity in proportion to
   the energy missing from $\mu g L_1$, the energy it starts with.
4. **Kuramoto** gets phase noise only; **Bounce** restarts a ball from its drop height once it
   has lost almost all of its energy.

---

## Output conditioning

Each tick, the three raw outputs $x$ go through:

1. **Slow DC removal**: $d \leftarrow d + a(x - d)$ with $a = \max(\Delta t/100,\ \Delta t/t)$,
   where $t$ is the simulated time since the restart. That is a running mean from the restart,
   then an exponential average over 100 units of simulated time. The DC holds while paused.
2. **Fixed soft clip**: $y = 0.5 + 0.5\tanh(G(x - d))$, with a fixed gain per system instead of
   an auto-gain, so peaks stay peaks.

| | Double | Elastic | Triple | 3 Body | Kuramoto | Magnetic | Atwood | Bounce |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| $G$ | 1.6 | 1.6 | 1.6 | 0.7 | 1 (linear, no DC) | 3 | 1.6 | 1.2 |

Kuramoto skips both stages: its outputs are already centred sines, sent as $0.5 + 0.5\sin\varphi$.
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
| Edge | Bounce · Wrap · Clip | Bounce | 3 Body: what happens at the edge of the box. |
| Attractor X / Y | −1.5 … 1.5 | 0 | 3 Body: position of the attractor point. |
| Attraction | 0 … 100 % | 0.5 % | 3 Body: pull towards the attractor ($k_{att}$ = Attraction / 10). |
| Coupling | 0 … 5 | 1 | Kuramoto: how strongly the clocks pull each other into sync. |
| Magnet 1-3 | 0 … 5 | 1 | Magnetic: strength of each magnet. |
| Height | 0.1 … 1 | 0.3 | Magnetic: height of the pendulum above the magnets. |
| Elasticity | 0 … 0.99 | 0.8 | Bounce: speed kept at each bounce. |
| Drop 1-3 | 0.1 … 3 | 1, 1.6, 2.5 | Bounce: height each ball is dropped from. |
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
