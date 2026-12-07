"""Stream large private installer files; never load whole EXEs/ZIPs into memory."""
import argparse
from pathlib import Path
import zipfile


def archive(base, output):
    base = Path(base).resolve()
    output = Path(output)
    if output.exists():
        raise ValueError("Result archive must be new")
    with zipfile.ZipFile(output, "x", zipfile.ZIP_DEFLATED, compresslevel=1, allowZip64=True) as result:
        for name in ("diagnostics", "delivery"):
            root = base / name
            if not root.is_dir():
                continue
            for path in sorted(root.rglob("*")):
                if path.is_symlink():
                    raise ValueError("Private result must be materialized")
                if path.is_file():
                    result.write(path, path.relative_to(base).as_posix())
    with zipfile.ZipFile(output) as result:
        if result.testzip() is not None:
            raise ValueError("Private result ZIP integrity failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("output")
    args = parser.parse_args()
    archive(args.base, args.output)
    print("Private result streamed and verified; ready for encryption")
