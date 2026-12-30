# AnTT probe

This folder holds the probes behind the post [Rattle against Goose](https://lang-bench.dev/posts/rattle-vs-goose-proofs-that-reach-the-bytes/). They check whether AnTT, the proof checker of Rattle, accepts a claim that has no proof. They do not test the Rattle compiler, and they measure no speed.

## Run it

1. Clone [Rattle](https://github.com/anthropics/rattle) and check out commit `3237c149`.
2. Build the two checkers:

   ```sh
   (cd rattle/antt && cargo build --release -p antt -p antt-core)
   ```

   This took us almost nine minutes on 20 cores. Rattle pins its own nightly toolchain.

3. Run the probes from the same folder as step 2, with the folder of the two programs and the AnTT library:

   ```sh
   bash benchmarks/antt-probe/run.sh rattle/antt/target/release rattle/antt/lib
   ```

The script copies the projects to a temporary folder. It runs 18 probes, and compares each exit code and one line of output with our result. It exits with 1 if any of them differs.

## Projects

| Folder | Content | Expected result |
|---|---|---|
| `p0` | A true theorem | Accepted |
| `p1` | A theorem with a hole | Refused. `--allow-holes` accepts it with exit code 0 |
| `p3` | A postulate that the project does not list | Refused |
| `p4` | The same postulate, listed in the project file | Accepted, and named as an axiom |
| `p4-wrong-name` | The postulate, listed under a wrong name | Refused |
| `p5` | A false theorem | Refused |
| `p6` | Two modules. The script then edits the lower one | Accepted, then refused, with and without the cache |

There is no `p2`.

## Results

`results/` holds the logs of our two runs on 18 December 2026, on Linux x86-64. We replaced the path of the work folder with `<probe>`. The first log also holds two mistakes of ours: a wrong axiom name in `p4`, and a missing `pub` in `p6`.

On 28 December 2026 we ran `run.sh` on Linux x86-64 with the programs from the first build. All 18 probes gave the recorded result.
