from dataclasses import dataclass
from typing import Optional

from goat.classes.plugin_base import PluginBase

from .service import UnitXService


@dataclass
class UnitXPluginOptions:
    base_url: str = "https://unitxfi.com/openai/actions"


class UnitXPlugin(PluginBase):
    def __init__(self, options: Optional[UnitXPluginOptions] = None):
        opts = options or UnitXPluginOptions()
        super().__init__("unitx", [UnitXService(base_url=opts.base_url)])

    def supports_chain(self, chain) -> bool:
        return True


def unitx(options: Optional[UnitXPluginOptions] = None) -> UnitXPlugin:
    return UnitXPlugin(options)
