# Liangyi workspace archive

Download all five `Liangyi-Workspace.zip.*.part` assets from the [workspace-2026-12-29 release](https://github.com/qz-i/liangyi-richi/releases/tag/workspace-2026-12-29).

Concatenate the parts in filename order:

```sh
cat Liangyi-Workspace.zip.*.part > Liangyi-Workspace.zip
sha256sum Liangyi-Workspace.zip
```

Expected SHA-256:

`1b580520dad0bff7e0f72b6f3801c1f103932161fbf4dff30263cb4fe643c084`

Extract the archive with `unzip`. It contains the full workspace and a `README-START.md` with local continuation instructions.
