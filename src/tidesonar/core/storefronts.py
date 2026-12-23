"""App Store storefront codes used by Apple public APIs."""

import json
from pathlib import Path
from typing import Annotated

from pydantic import AfterValidator, StringConstraints

STORES = json.loads(Path(__file__).with_name("stores.json").read_text(encoding="utf-8"))
STORE_CODES = list(STORES)
STOREFRONTS = {k: v["front"] for k, v in STORES.items() if v["front"]}


def store(code: str) -> str:
    if code not in STORES:
        raise ValueError("未知商店代码")
    return code


Country = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True), AfterValidator(store)
]
Term = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)
]

STORE_NAMES = {
    "us": "美国",
    "gb": "英国",
    "ca": "加拿大",
    "au": "澳大利亚",
    "nz": "新西兰",
    "cn": "中国大陆",
    "jp": "日本",
    "kr": "韩国",
    "hk": "香港",
    "tw": "台湾",
    "sg": "新加坡",
    "in": "印度",
    "de": "德国",
    "fr": "法国",
    "it": "意大利",
    "es": "西班牙",
    "br": "巴西",
    "mx": "墨西哥",
    "nl": "荷兰",
    "se": "瑞典",
    "no": "挪威",
    "dk": "丹麦",
    "fi": "芬兰",
    "ch": "瑞士",
    "at": "奥地利",
    "be": "比利时",
    "ie": "爱尔兰",
    "pt": "葡萄牙",
    "pl": "波兰",
    "tr": "土耳其",
    "id": "印度尼西亚",
    "th": "泰国",
    "vn": "越南",
    "my": "马来西亚",
    "ph": "菲律宾",
    "za": "南非",
    "ru": "俄罗斯",
    "ua": "乌克兰",
    "il": "以色列",
    "sa": "沙特阿拉伯",
    "ae": "阿联酋",
    "ar": "阿根廷",
    "cl": "智利",
    "co": "哥伦比亚",
    "eg": "埃及",
}


def store_name(code: str) -> str:
    return STORE_NAMES.get(
        code.lower(), STORES.get(code.lower(), {}).get("name", code.upper())
    )
