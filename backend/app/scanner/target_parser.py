"""Strict IPv4 target parsing and bounded target expansion."""

from dataclasses import dataclass
import ipaddress
import re


class TargetValidationError(ValueError):
    """Raised for malformed or over-limit scan targets."""


@dataclass(frozen=True, slots=True)
class ParsedTarget:
    canonical: str
    addresses: tuple[str, ...]


_RANGE_RE = re.compile(r"^\s*(\S+)\s*-\s*(\S+)\s*$")


def parse_target(target: str, *, max_targets: int) -> ParsedTarget:
    """Accept one IPv4, an inclusive IPv4 range, or CIDR; reject IPv6."""
    value = target.strip()
    if not value:
        raise TargetValidationError("Target must not be blank")
    if "/" in value:
        try:
            network = ipaddress.ip_network(value, strict=False)
        except ValueError as exc:
            raise TargetValidationError("Target is not a valid IP network") from exc
        if not isinstance(network, ipaddress.IPv4Network):
            raise TargetValidationError("IPv6 targets are not supported")
        count = network.num_addresses if network.prefixlen >= 31 else network.num_addresses - 2
        if count > max_targets:
            raise TargetValidationError(f"Target expands to {count} hosts; maximum is {max_targets}")
        addresses = tuple(str(address) for address in network.hosts())
        canonical = str(network)
    elif "-" in value:
        match = _RANGE_RE.fullmatch(value)
        if not match:
            raise TargetValidationError("Range must use start-end IPv4 format")
        try:
            start = ipaddress.ip_address(match.group(1))
            end = ipaddress.ip_address(match.group(2))
        except ValueError as exc:
            raise TargetValidationError("Range contains an invalid IP address") from exc
        if not isinstance(start, ipaddress.IPv4Address) or not isinstance(end, ipaddress.IPv4Address):
            raise TargetValidationError("IPv6 targets are not supported")
        if int(start) > int(end):
            raise TargetValidationError("Range start must be less than or equal to range end")
        count = int(end) - int(start) + 1
        if count > max_targets:
            raise TargetValidationError(f"Target expands to {count} hosts; maximum is {max_targets}")
        addresses = tuple(str(ipaddress.IPv4Address(int(start) + offset)) for offset in range(count))
        canonical = f"{start}-{end}"
    else:
        try:
            address = ipaddress.ip_address(value)
        except ValueError as exc:
            raise TargetValidationError("Target is not a valid IP address") from exc
        if not isinstance(address, ipaddress.IPv4Address):
            raise TargetValidationError("IPv6 targets are not supported")
        addresses = (str(address),)
        canonical = str(address)
    if len(addresses) > max_targets:
        raise TargetValidationError(
            f"Target expands to {len(addresses)} hosts; maximum is {max_targets}"
        )
    return ParsedTarget(canonical=canonical, addresses=addresses)
