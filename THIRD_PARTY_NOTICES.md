# Third-Party Notices

IronEye includes, bundles, or loads at runtime the third-party components
listed below. Each component remains under its own license, and nothing in
this file re-licenses those components or grants rights to IronEye's own
source code, which is released under the [MIT License](./LICENSE).

If you redistribute IronEye, keep this file (or the applicable license texts)
with the distribution, and make it available from the deployed site.

## 1. 3D models, URDF, and textures — Elephant Robotics

- **Source:** <https://github.com/elephantrobotics/mycobot_ros/tree/noetic/mycobot_description>
- **License:** BSD 2-Clause
- **Copyright:** Copyright (c) 2020, Elephant Robotics

Bundled files:

- `public/models/G_base.dae`
- `public/models/joint1_pi.dae` and `public/models/joint2.dae` … `joint7.dae`
- `public/models/gripper_base.dae`
- `public/models/gripper_left1.dae` … `gripper_left3.dae`
- `public/models/gripper_right1.dae` … `gripper_right3.dae`
- `public/models/joint1.png` … `joint7.png`
- The URDF geometry, joint origins, and axes reproduced in
  `app/components/robot-assembly.ts` (based on
  `mycobot_280_pi.urdf` / `mycobot_280m5_with_gripper_parallel.urdf`
  from the same package)

The `.glb` files (`G_base.glb`, `joint1_pi.glb` … `joint7.glb`) are
conversions of those `.dae` meshes and are derivative works of the same
BSD-2-Clause material. They are distributed under the same terms.

### BSD 2-Clause License

```text
BSD 2-Clause License

Copyright (c) 2020, Elephant Robotics
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## 2. Python packages loaded at runtime

These packages are not vendored in this repository. They are downloaded and
executed in the browser through Pyodide when the Python editor starts.

| Component | Version | License | Copyright / source |
| --- | --- | --- | --- |
| `pymycobot` | 3.9.0 | MIT | Copyright (c) 2020 Elephant Robotics — <https://github.com/elephantrobotics/pymycobot> |
| `pyodide-http` | 0.2.2 | MIT | <https://github.com/koenvo/pyodide-http> |
| NumPy | Pyodide build | BSD 3-Clause | Copyright (c) 2005-2026, NumPy Developers — <https://numpy.org> |
| Pyodide | loaded by `react-py` | Mozilla Public License 2.0 | <https://github.com/pyodide/pyodide> |

**Pyodide / MPL-2.0:** Pyodide is used as an unmodified library loaded from a
CDN. If you self-host Pyodide or modify its files, you must comply with the
MPL-2.0, including making the source of your modified MPL-covered files
available. The full text is at
<https://www.mozilla.org/en-US/MPL/2.0/>.

**NumPy / BSD-3-Clause:** the full text is at
<https://numpy.org/doc/stable/license.html>.

## 3. JavaScript and TypeScript packages bundled into the app

| Component | Version | License | Copyright |
| --- | --- | --- | --- |
| Next.js | 16.4.6 | MIT | Copyright (c) 2025 Vercel, Inc. |
| React | 19.3.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| React DOM | 19.3.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| three.js | 0.187.0 | MIT | Copyright © 2010-2026 three.js authors |
| `@react-three/fiber` | 9.8.2 | MIT | Copyright (c) Paul Henschel |
| `@react-three/drei` | 10.7.9 | MIT | Copyright (c) 2020 react-spring |
| `react-py` | 1.11.7 | MIT | Copyright (c) 2022 Eli Lamb |
| Tailwind CSS | 4.3.3 | MIT | Copyright (c) Tailwind Labs, Inc. |

`public/react-py-sw.js` is a compiled build of `react-py` and is covered by the
same MIT license and copyright notice.

### MIT License

```text
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Each MIT-licensed component keeps its own copyright line, listed in the table
above.

## 4. Build and development tooling

These packages are used to build and lint the project and are not part of the
application runtime, but they are listed for completeness.

| Component | License |
| --- | --- |
| TypeScript | Apache License 2.0 |
| ESLint | MIT |
| `eslint-config-next` | MIT |
| `@types/node`, `@types/react`, `@types/react-dom`, `@types/three` | MIT |
| `@tailwindcss/turbopack` | MIT |

- Apache License 2.0: <https://www.apache.org/licenses/LICENSE-2.0>
- MIT: see the text in section 3.

## 5. Artwork and generated assets

- `docs/banner.svg` is original artwork created for IronEye and is distributed
  under the same license as the project's own code.
- `public/models/gripper.png` was generated for this project with OpenAI's
  image generation service on 2026-12-01. Its embedded C2PA content
  credentials are retained. It is distributed under the same license as the
  project's own code.

## 6. Reporting an issue

If you believe a component is missing an attribution or is included under the
wrong terms, please open an issue at
<https://github.com/eziocard/next-ironeye/issues>.
