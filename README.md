# pendulum-3body-lfo

A chaotic modulation source for Max for Live: four physically simulated systems driving three signal-rate modulation channels, each mappable to up to eight Live parameters.

# Pendulum / 3-Body LFO — Max for Live

The device replaces the periodic oscillator of a conventional LFO with a **numerically integrated non-linear dynamical system**. A double pendulum, an elastic double pendulum, a triple pendulum and a gravitational three-body problem are integrated in JavaScript (`v8`) with a fourth-order Runge–Kutta scheme; the state of the system is then reduced to three normalised control channels and sent at signal rate to Ableton Live's parameter modulation layer through `live.remote~`.

What distinguishes it from an LFO with a "random" or "chaos" waveform is that the three outputs are **deterministic, continuous and mutually correlated**: they are three projections of the *same* physical state. Two mapped parameters never drift independently, they share the phase relationship imposed by the coupling of the mechanical system, and that relationship changes qualitatively as mass, length, gravity and damping are moved. The trajectories are aperiodic but bounded, so the modulation never repeats and never runs away.

---

## Signal Chain

```
live.toggle (RUN) ──► metro (Δt = 1…200 ms)
                        │  bang
                        ▼
              ┌─────────────────────────────┐
 UI messages  │  v8 pendulum_3body          │   RK4 step of the active system
 (gravity,    │  • 4 state models           │   NaN/Inf guard → auto reset
  mass, ...) ─►  • damping / perpetual mode │
              │  • DC removal + tanh clip   │
              └───────┬───────────┬─────────┘
                      │           │
     "ui <sys> x1 y1 …"           "m1 m2 m3"   (3 floats, 0…1, 0.5 = rest)
                      │           │
                      ▼           ▼
              route ui        unpack 0. 0. 0.
                      │           │
                      ▼           ├──► sig~ ──► zs.MultiMap (R) ──┐
        v8ui visualizer.js        ├──► sig~ ──► zs.MultiMap (G) ──┤ 8 × poly~ Abl.Map
        (neon plot + trails)      └──► sig~ ──► zs.MultiMap (B) ──┘        │
                                                                           ▼
                                                        live.remote~ @normalized 1
                                                        live.modulate~   → Live parameters

plugin~ ──────────────────────────────────────────────────────────────► plugout~
        (stereo pass-through: the device carries no audio processing)
```

The device is an **Audio Effect** (`amxdtype: aaaa`), 819 × 169 px, audio passing through untouched. `poly~` voices are muted while their mapping slot is empty, so an unmapped device costs close to nothing.

---

## Key Features

- **Four interchangeable dynamical systems** sharing one integrator, one parameter set and one output format: double pendulum, elastic double pendulum, triple pendulum, gravitational three-body problem. Switching system re-seeds the state and resets the output conditioning, so no residual DC or peak estimate carries across.
- **RK4 integration** with a fixed step, decoupled from the scheduler rate: the `speed` field sets the integration step $\Delta t_{sim}$, the `Δt` slider sets how often the scheduler asks for a step. Simulated time advances at $\Delta t_{sim} \cdot 1000/\Delta t_{ms}$ units per second — 2.5 units/s at the defaults.
- **Three signal-rate modulation channels**, mapped through Ableton's own `Abl.Map` abstraction: **8 destinations per channel, 24 in total**, each with its own range, polarity and remote/modulate mode.
- **Bipolar output by design:** all three channels are instantiated with the bipolar flag on, so `0.5` is mechanical rest *and* zero modulation. An unused channel outputs a constant 0.5 and therefore leaves its targets untouched.
- **Self-calibrating output:** a very slow leaky-mean DC tracker recentres each channel, and a fixed `tanh` soft clip bounds it to $[0,1]$ without the pumping of an auto-gain. Peaks stay peaks; the average stays at rest.
- **Perpetual mode:** damping is bypassed and replaced by a proportional noise floor plus a soft velocity limiter, both scaled to a *characteristic velocity* derived from the current masses, lengths and gravity. The system neither dies out at high damping nor explodes at extreme gravity, and keeps producing modulation indefinitely.
- **Numerical safety net:** every state variable is hard-clamped after each step, the triple-pendulum mass matrix determinant is floored away from zero, gravitational and spring denominators are softened, and any NaN/Inf in the state triggers an automatic reset on the following bang.
- **Context-sensitive interface:** the dials that do not affect the selected system are deactivated automatically, so the panel only ever exposes the degrees of freedom that matter.
- **Real-time `v8ui` visualiser** at the left of the device: rods, neon nodes with three-layer glow, 40-frame fading trails, HUD corner brackets, and an auto-zoom that tracks the excursion of the system. Node colours (red / green / blue) are the colours of the three modulation rows, so the mapping is readable at a glance.

---

## The Four Systems

Common notation: $g$ gravity, $m_i$ masses, $L_i$ lengths, $b$ damping coefficient. All equations are stated as implemented in `pendulum_3body.js`, damping included.

### 0 — Double Pendulum

State: $[\theta_1, \theta_2, \omega_1, \omega_2]$, seeded at $\theta_1 = \theta_2 = \pi/2$. With $\delta = \theta_1 - \theta_2$ and $D = (2m_1 + m_2) - m_2\cos 2\delta$:

$$\dot{\omega}_1 = \frac{-g(2m_1+m_2)\sin\theta_1 - m_2 g \sin(\theta_1 - 2\theta_2) - 2\sin\delta\, m_2\left(\omega_2^2 L_2 + \omega_1^2 L_1 \cos\delta\right)}{L_1 D} - b\,\omega_1$$

$$\dot{\omega}_2 = \frac{2\sin\delta\left(\omega_1^2 L_1 (m_1+m_2) + g(m_1+m_2)\cos\theta_1 + \omega_2^2 L_2 m_2 \cos\delta\right)}{L_2 D} - b\,\omega_2$$

### 1 — Elastic Double Pendulum

Cartesian state: $[x_1, y_1, x_2, y_2, v_{x1}, v_{y1}, v_{x2}, v_{y2}]$. The two rigid rods become linear springs of **fixed stiffness $k = 150$** and rest lengths $L_1, L_2$, so $L_1$ and $L_2$ set equilibrium extension rather than a hard constraint:

$$F_1 = -k\left(\lVert \mathbf{r}_1 \rVert - L_1\right), \qquad F_2 = -k\left(\lVert \mathbf{r}_2 - \mathbf{r}_1 \rVert - L_2\right)$$

$$\mathbf{a}_1 = \frac{F_1 \hat{\mathbf{r}}_1 - F_2 \hat{\mathbf{r}}_{12}}{m_1} + g\,\hat{\mathbf{y}} - b\,\mathbf{v}_1, \qquad \mathbf{a}_2 = \frac{F_2 \hat{\mathbf{r}}_{12}}{m_2} + g\,\hat{\mathbf{y}} - b\,\mathbf{v}_2$$

Both distances are floored at $0.01$ to keep the unit vectors defined through the origin. This is the only system where the bodies can leave the circle of the rods entirely — at low $k$-to-mass ratios it breathes radially as well as swinging.

### 2 — Triple Pendulum

State: $[\theta_1, \theta_2, \theta_3, \omega_1, \omega_2, \omega_3]$, seeded at $\pi/2$. The system is written in the standard Lagrangian form $\mathbf{M}(\boldsymbol{\theta})\,\dot{\boldsymbol{\omega}} = \mathbf{R}(\boldsymbol{\theta}, \boldsymbol{\omega})$ with the symmetric mass matrix

$$\mathbf{M} = \begin{bmatrix} (m_1{+}m_2{+}m_3)L_1^2 & (m_2{+}m_3)L_1L_2\cos(\theta_1{-}\theta_2) & m_3L_1L_3\cos(\theta_1{-}\theta_3) \\ \cdot & (m_2{+}m_3)L_2^2 & m_3L_2L_3\cos(\theta_2{-}\theta_3) \\ \cdot & \cdot & m_3L_3^2 \end{bmatrix}$$

and the right-hand side collecting gravity and centrifugal coupling, e.g.

$$R_1 = -(m_1{+}m_2{+}m_3)\,g L_1 \sin\theta_1 - (m_2{+}m_3)L_1L_2\,\omega_2^2\sin(\theta_1{-}\theta_2) - m_3L_1L_3\,\omega_3^2\sin(\theta_1{-}\theta_3)$$

$\mathbf{M}$ is inverted analytically by cofactor expansion (Cramer's rule) rather than numerically; $\det\mathbf{M}$ is floored at $10^{-4}$ to survive the near-degenerate configurations reachable at extreme mass ratios.

### 3 — Three-Body Problem

State: three positions and three velocities in the plane, seeded as Lagrange's equilateral configuration — bodies at $120°$ on the unit circle with tangential velocities. Softened Newtonian attraction, with the `gravity` dial acting as the gravitational constant ($G = 5g$) and a softening length $\varepsilon = 0.5$:

$$\mathbf{a}_i = \sum_{j \neq i} \frac{G\,m_j\,(\mathbf{r}_j - \mathbf{r}_i)}{\left(\lVert \mathbf{r}_j - \mathbf{r}_i \rVert^2 + \varepsilon\right)^{3/2}} \;-\; k_{att}\left(\mathbf{r}_i - \mathbf{r}_{att}\right) \;-\; \frac{b\,\mathbf{v}_i}{m_i}$$

Softening removes the singularity of close encounters, which would otherwise produce an unbounded acceleration and destroy the state within one step. The second term is a **point attractor**: a linear spring of stiffness `attraction` pulling every body towards `(X_att, Y_att)`, mass-independent by construction. At $k_{att} = 0$ the system is free and bodies can be ejected; raising it turns the three-body problem into a bounded, orbit-like generator that never leaves the frame. Note that damping here is divided by the mass, unlike in the other three systems.

---

## Integration and Stability

| Mechanism | Implementation |
| --- | --- |
| **Integrator** | Classical RK4, four derivative evaluations per step, fixed $\Delta t_{sim}$. Chosen over symplectic Euler because the elastic and gravitational systems are stiff enough that a first-order scheme visibly loses energy at the step sizes required for a responsive modulation rate. |
| **Hard clamp** | Every state component is clamped to $\pm 80$ after each step, as a last-resort barrier against divergence. |
| **Corruption guard** | `isStateCorrupt()` scans for NaN/Inf at each bang and re-seeds the system before integrating. |
| **Determinant floor** | Triple pendulum: $\lvert\det\mathbf{M}\rvert \geq 10^{-4}$. |
| **Denominator softening** | Springs: distances floored at $0.01$. Gravitation: $\varepsilon = 0.5$ added to $d^2$. |
| **Parameter clamps** | Applied inside the engine, independently of the UI ranges (see the parameter table). |

### Perpetual Mode

With `perpetual` engaged, $b$ is forced to zero and two compensating mechanisms are enabled, both scaled to a **characteristic velocity** $v_c$ recomputed from the current parameters at every derivative evaluation:

| System | $v_c$ |
| --- | --- |
| Double / Triple pendulum | $3.5\sqrt{(\lvert g \rvert + 2)/L_{min}}$ — the pendulum scale $\sqrt{g/L}$ |
| Elastic | $\sqrt{150/m_{min}} + \sqrt{(\lvert g \rvert + 1)(L_1 + L_2)}$ — spring plus gravity |
| Three-body | $1.3\sqrt{(5\lvert g \rvert + 2)\,m_{max}}$ — orbital velocity |

with $v_c \leq 0.85 \cdot 80$, so the soft limiter always engages before the hard clamp does.

1. **Noise floor** — a uniform micro-force of amplitude $0.03\,v_c$ is injected into each degree of freedom independently, keeping the system away from the fixed points where an undamped simulation can stall. In the three-body case the force is scaled by mass so that the resulting *acceleration* is mass-independent.
2. **Soft limiter** — above $v_c$ a velocity-proportional braking term is applied (coefficient $0.15$ / $0.2$ / $0.1$ / $0.3$ by system), acting as a knee rather than a wall.

Because $v_c$ is derived rather than fixed, extreme settings no longer break the mode: high gravity does not saturate the limiter into freezing the system, and low gravity does not leave the noise floor dominating the dynamics.

---

## Output Conditioning

Three channels are emitted per bang, always in $[0,1]$ with $0.5$ as rest.

| System | Ch. 1 (R) | Ch. 2 (G) | Ch. 3 (B) |
| --- | --- | --- | --- |
| **Double** | $\sin\theta_1$ | $\sin\theta_2$ | *off* (constant 0.5) |
| **Elastic** | $\sin$ of body 1 angle from vertical | $\sin$ of the second segment angle | *off* (constant 0.5) |
| **Triple** | $\sin\theta_1$ | $\sin\theta_2$ | $\sin\theta_3$ |
| **Three-body** | $\lVert \mathbf{v}_1 \rVert$ | $\lVert \mathbf{v}_2 \rVert$ | $\lVert \mathbf{v}_3 \rVert$ |

The angular systems output a **position** projection — bounded in $[-1,1]$ by construction, oscillatory, with the sign of the swing preserved. The three-body system outputs **speed magnitude**, which is strictly positive and impulsive: it peaks at periapsis and falls towards zero at apoapsis, which is why it is the one system that genuinely needs the DC stage below.

Each raw channel then passes through:

1. **Leaky-mean DC removal.** $d_n = 0.9995\,d_{n-1} + 0.0005\,x_n$, subtracted from the signal. At the default 20 ms scheduler rate this is a one-pole tracker with $\tau \approx 40$ s (corner around 4 mHz): fast enough to recentre a drifting orbit, slow enough to leave the musical range of the modulation untouched. The rest position of the channel becomes its own running average.
2. **Fixed `tanh` soft clip.** $y = \tanh(G_{sys}\,\hat{x})$ with $G_{sys} = 1.6$ for the three pendula and $0.7$ for the three-body system, then mapped to $0.5 + 0.5\,y$. A fixed gain rather than a normaliser: transients keep their relative height instead of being pumped back to full scale.

---

## Modulation Routing

Each channel is converted to a signal by `sig~` and fed to an instance of `zs.MultiMap`, a wrapper hosting **eight `Abl.Map` voices inside a `poly~`** (muted when unmapped). Every slot exposes, in the compact row and in the expanded multimap panel:

| Control | Function |
| --- | --- |
| **Map** | Arms mapping; the next Live parameter touched becomes the destination. |
| **Parameter** | Name of the mapped destination, with an **X** to unmap. |
| **Range** | Two values delimiting the modulation span within the destination's own range. |
| **Polarity** | `+/-` bipolar or `+` unipolar (`Polarity_*.svg` icons). |
| **Remote** | `Abl.Map` switches between `live.remote~` (direct remote control) and `live.modulate~` (modulation on top of existing automation). |

Modulation is delivered at **signal rate** through `live.remote~ @normalized 1`, so the destination follows the physics without the granularity of `live.object` messages. Note that the underlying signal is a zero-order hold updated once per scheduler tick: the effective modulation bandwidth is set by the `Δt` slider, not by the audio sample rate.

---

## Parameters

UI ranges and internal clamps do not always coincide; the engine clamp is authoritative.

| Control | Message to `v8` | UI range | Engine clamp | Default |
| --- | --- | --- | --- | --- |
| **gravity** | `gravity $1` | −30 … 30 | ±20 | 5.0 |
| **mass_1/2/3** | `mass1/2/3 $1` | 0.1 … 10 | ≥ 0.5 | 1.0 |
| **length_1/2/3** | `length1/2/3 $1` | 0.1 … 3 | ≥ 0.5 | 1.0 |
| **damping** | `damping $1` | 0 … 2 | 0 … 2 | 0.5 |
| **speed** ($\Delta t_{sim}$) | `speed $1` | 0.01 … 0.2 | 0.01 … 0.1 | 0.05 |
| **Δt** (scheduler) | `metro` right inlet | 1 … 200 ms | — | 20 ms |
| **X_att / Y_att** | `attractx/y $1` | 0 … 1 → scaled to −5 … 5 | ±5 | 0 (dial at 0.5) |
| **attraction** | `attraction $1` | 0 … 100 % → scaled to 0 … 10 | 0 … 10 | 0.05 |
| **normal / perpetual** | `perpetualmode $1` | tab | — | normal |
| **system** | integer 0–3 | menu | 0–3 | Double |
| **RUN!** | `metro` on/off | toggle | — | on at load |
| **RESET/START** | `reset` | button | — | — |

Negative gravity is deliberately allowed and survives a reset: the pendula hang upwards and the three-body system becomes repulsive, held together only by the point attractor.

### Active Parameters by System

Inactive dials are greyed out but retain their value, which the engine keeps using where the equations require it.

| | gravity | m1 | m2 | m3 | L1 | L2 | L3 | damping | X/Y_att | attraction |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Double** | ● | ● | ○ | ○ | ● | ○ | ○ | ● | ○ | ○ |
| **Elastic** | ● | ● | ● | ○ | ● | ● | ○ | ● | ○ | ○ |
| **Triple** | ● | ● | ● | ● | ● | ● | ● | ○ | ○ | ○ |
| **Three-body** | ● | ● | ● | ● | ○ | ○ | ○ | ○ | ● | ● |

---

## Engine Message Reference

`pendulum_3body.js` exposes its parameters as message handlers on the `v8` object:

| Message | Effect |
| --- | --- |
| `bang` | Integrity check, one RK4 step, emit `ui …` list and 3-channel list. |
| `<int 0–3>` | Select system. Re-seeds the state and clears peak/DC trackers; ignored if the system is already active. |
| `gravity`, `mass1…3`, `length1…3`, `damping`, `speed` | Physical parameters, clamped as above. |
| `perpetualmode <0/1>` | Toggle perpetual mode. |
| `attractx`, `attracty`, `attraction` | Point attractor of the three-body system. |
| `reset` | Re-seed the current system, clear peak and DC trackers. |

Outlet 0 emits two messages per bang: `ui <system> <x1 y1 x2 y2 …>` with coordinates already normalised to $[-1,1]$, and a bare list of three floats for the modulation channels.

---

## Visualiser

`visualizer.js` runs in a `v8ui` and receives only the `ui` stream:

- **Auto-zoom** — the engine tracks the peak absolute coordinate with a decaying estimator (`uiPeak *= 0.9995`, floor 0.1) and divides by it, so a slow pendulum and an ejected three-body orbit both fill the frame. The estimator decays over roughly 40 s at the default rate, which is what makes the zoom breathe instead of snapping.
- **Trails** — 40 points per body, with alpha and line width ramped along the trail; cleared on system change. About 0.8 s of history at the default rate.
- **Neon nodes** — three concentric passes (wide translucent halo, coloured core, white specular dot).
- **HUD** — corner brackets, and for the three-body system a thin white cross with glow marking the origin, i.e. the frame of reference the attractor coordinates refer to.

---

## Repository Contents

| File | Role |
| --- | --- |
| `pendulum_3body_lfo.amxd` | The device. Audio Effect, stereo pass-through, 819 × 169 px. |
| `pendulum_3body.js` | Physics engine loaded by `v8`: the four models, RK4, output conditioning. |
| `visualizer.js` | `v8ui` renderer: rods, neon nodes, trails, HUD, auto-zoom. |
| `zs.MultiMap.maxpat` | Mapping row: 8 × `poly~ Abl.Map` plus the expandable multimap panel and its layout scripting. |
| `Abl.Map.maxpat` | Ableton's mapping abstraction: `live.remote~` / `live.modulate~`, range, polarity, id storage, self-muting when unmapped. |
| `Abl.MapUi.maxpat` | Interface for a single mapping slot: Map button, parameter name, range, polarity, remote toggle. |
| `getObjectRect.js` | Helper used by `zs.MultiMap` to read a named object's presentation rect and scale the panel to the bpatcher width. |
| `Polarity_PlusLarge.svg`, `Polarity_MinusLarge.svg`, `Polarity_PlusMinusLarge.svg` | Polarity icons for the mapping UI. |

All files must sit in the same folder — `Abl.Map`, `Abl.MapUi`, `zs.MultiMap`, the two `.js` files and the SVGs are resolved by name from the device's own path.

---

## Requirements

- **Ableton Live 12** with **Max for Live**.
- **Max 9.1** (x64) — the device is saved with that version and relies on `v8` and `v8ui`.
- No external packages.

Validated on Windows 11 / Ableton Live 12.3 / Max 9.1.

---

## Usage

1. Copy the whole folder into your Ableton User Library and drop `pendulum_3body_lfo.amxd` onto a track. Audio passes through, so the position in the chain is irrelevant.
2. Choose a **system** from the menu. `RUN!` is already on at load; `RESET/START` re-seeds the state at any time.
3. Hit **Map** on one of the three rows (R, G, B) and touch a parameter in Live. Set its **Range** and **Polarity**, and repeat — up to eight destinations per row, expandable through the multimap panel.
4. Shape the motion with **gravity**, **masses**, **lengths** and **damping**. Watch the visualiser: what you see is exactly what the mapped parameters are doing, one colour per row.
5. Set the modulation rate with **speed** (how much simulated time per step) and **Δt** (how often a step is taken). Small `speed` with small `Δt` gives smooth, slow drift; large `speed` with large `Δt` gives coarse, stepped movement.
6. Switch to **perpetual** for a source that never settles, or stay in **normal** and use `damping` for gestures that decay towards rest after each reset.
7. On the three-body system, use **attraction** to decide whether the bodies are free to escape or held in bounded orbits, and **X_att / Y_att** to move the centre they orbit around.

> **Rate vs. resolution:** the modulation signal is a zero-order hold refreshed once per scheduler tick. Above roughly 50 ms of `Δt`, steps become audible as zipper noise on sensitive destinations (filter cutoff, pitch). Keep `Δt` low and use `speed` to slow the physics down instead.

---

## Implementation Notes and Known Limitations

- **Frozen dials.** Deactivated dials keep their last value and the equations keep using it. On the double pendulum, `mass_2` and `length_2` are greyed out but still appear in the equations of motion; on the triple pendulum and the three-body system, `damping` is greyed out while still being applied. Values inherited from another system therefore carry over silently — a reset does not restore them to their defaults.
- **UI ranges wider than engine clamps.** `gravity` reaches ±30 on the dial against a ±20 clamp, and `speed` reaches 0.2 against a 0.1 clamp: the outer portion of both controls has no effect.
- **Angle clamping.** The $\pm 80$ safety clamp is applied to every state component, angles included. A pendulum left spinning in the same direction accumulates $\theta$ without bound and reaches the clamp after roughly 13 revolutions, where it stalls. Wrapping angles modulo $2\pi$ instead of clamping them would remove the issue without weakening the barrier on the velocities.
- **Parameter long names.** The Live parameters carry their default long names (`live.dial[1]`, …) while only the short names are set, so automation lanes and remote-control lists show generic entries. Setting the long names would make the device readable from Live's automation view.
- **Message routing.** `unpack 0. 0. 0.` is connected directly to the `v8` outlet and therefore also receives the `ui …` list, whose first element is a symbol. Taking the modulation list from the right outlet of `route ui` would keep the Max console clean.
- **Leftovers.** A `send list` with no matching receive and a stored message box of three floats remain in the patch as debug taps.

---

## Roadmap

- Slew limiting or interpolation between scheduler ticks, to decouple modulation smoothness from `Δt`.
- Per-channel depth (the `zs.MultiMap` depth inlet is already there, currently unconnected) and per-channel polarity from the device panel.
- Tempo-synced scheduler as an alternative to free-running `Δt`, so the chaos can be anchored to the transport.
- Additional derived outputs: angular velocity and kinetic energy alongside the position/speed projections already implemented.
- Snapshot and morphing of initial conditions, exploiting exactly the sensitivity to initial conditions the systems are chosen for.

---

## References

- Shinbrot, T., Grebogi, C., Wisdom, J., & Yorke, J. A. (1992). *Chaos in a Double Pendulum*. American Journal of Physics, 60(6), 491–499.
- Levien, R. B., & Tan, S. M. (1993). *Double Pendulum: An Experiment in Chaos*. American Journal of Physics, 61(11), 1038–1044.
- Aarseth, S. J. (2003). *Gravitational N-Body Simulations: Tools and Algorithms*. Cambridge University Press. (Softening of close encounters.)
- Press, W. H., Teukolsky, S. A., Vetterling, W. T., & Flannery, B. P. (2007). *Numerical Recipes*, 3rd ed. Cambridge University Press. (Runge–Kutta schemes.)
- Di Scipio, A. (2003). *'Sound is the Interface': From Interactive to Ecosystemic Signal Processing*. Organised Sound, 8(3), 269–277.

---

## To the users

Contributions are welcome. Suggestions on the integration scheme, on the output conditioning, or on additional dynamical systems sharing the same three-channel interface are especially appreciated.
