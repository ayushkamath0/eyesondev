"""Rules use publisher metadata only. Unknown announcements remain link-only."""
import json
from pathlib import Path
import re

RECIPES = json.loads(Path("recipes.json").read_text(encoding="utf8"))
TAGS = {
    "Testing": r"\b(testing|tests?|conformance|benchmarks?)\b",
    "Infrastructure": r"\b(nodes?|volumes?|storage|pods?|clusters?|scheduling|cpu)\b",
    "Platform": r"\b(platform|kubelet|kube-proxy|kueue|operator|kubectl)\b",
    "Tooling": r"\b(rustup|compiler|cargo|kubectl|refactoring|toolchain)\b",
    "Backend": r"\b(backend|http|servers?|proxy|connection)\b",
    "Data": r"\b(data|json|databases?)\b",
    "APIs": r"\b(apis?|http|json)\b",
}


def annotate(article, titles):
    recipe = RECIPES.get(article['url'])
    if recipe:
        article.update(recipe)
        return
    article['tags'] = [article['source']] + [
        tag for tag, pattern in TAGS.items() if re.search(pattern, article['title'], re.I)
    ]
    release = re.fullmatch(r'Announcing Rust (\d+\.\d+)\.([1-9]\d*)', article['title'])
    if article['source'] != 'Rust' or not release:
        return
    branch, patch = release.groups()
    current, previous = f'{branch}.{patch}', f'{branch}.{int(patch)-1}'
    if ('Rust', 'Announcing Rust '+previous) not in titles:
        return
    article.update(
        tags=['Rust', 'Testing', 'Tooling'],
        summary=f'Rust {current} is available. Compare it with {previous} before changing CI.',
        impact=f'The feed includes both patch versions. A pinned test matrix isolates the compiler '
               f'change from unrelated dependency updates. Check the release notes for fix details.',
        project=dict(
            art=5, name=f'Check Rust {current} against {previous}',
            pitch='Catch a change in build or test outcomes before moving your team to the new patch.',
            level='Beginner', time='3–5 hours', stack='Rust · Cargo · Python',
            reason=f'The Rust Blog announced both {previous} and {current}. Use them as a controlled pair.',
            steps=[
                f'Pin a small crate and lockfile. Install Rust {previous} and {current} side by side.',
                'Run cargo check --locked and cargo test --locked on the same checkout under each toolchain.',
                'Save versions, exit codes and test totals. Add a fixture with one changed outcome to test the comparison.',
            ],
            skills='Regression testing and CI matrices',
            done='Record all four command outcomes. Flag the injected difference and report zero differences on identical inputs.',
        )
    )
