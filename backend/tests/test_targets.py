import pytest

from app.scanner.target_parser import TargetValidationError, parse_target


def test_single_ipv4() -> None:
    parsed = parse_target("192.168.1.10", max_targets=256)
    assert parsed.canonical == "192.168.1.10"
    assert parsed.addresses == ("192.168.1.10",)


def test_cidr_expands_only_usable_hosts() -> None:
    parsed = parse_target("192.168.1.5/30", max_targets=256)
    assert parsed.canonical == "192.168.1.4/30"
    assert parsed.addresses == ("192.168.1.5", "192.168.1.6")


def test_range_is_inclusive() -> None:
    parsed = parse_target("192.168.1.10-192.168.1.12", max_targets=256)
    assert parsed.addresses == ("192.168.1.10", "192.168.1.11", "192.168.1.12")


@pytest.mark.parametrize(
    "target",
    ["999.1.1.1", "192.168.1.0/99", "2001:db8::1", "2001:db8::1-2001:db8::2"],
)
def test_invalid_or_ipv6_targets_are_rejected(target: str) -> None:
    with pytest.raises(TargetValidationError):
        parse_target(target, max_targets=256)


def test_reversed_range_is_rejected() -> None:
    with pytest.raises(TargetValidationError, match="start"):
        parse_target("192.168.1.20-192.168.1.10", max_targets=256)


@pytest.mark.parametrize("target", ["192.168.0.0/23", "0.0.0.0/0"])
def test_oversized_network_rejected_without_expansion(target: str) -> None:
    with pytest.raises(TargetValidationError, match="maximum"):
        parse_target(target, max_targets=256)
