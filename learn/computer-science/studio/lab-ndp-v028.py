from ipaddress import IPv6Address, IPv6Network

ON_LINK = IPv6Network('2001:db8:1::/64')
ROUTER = IPv6Address('fe80::1')
BASE = int(IPv6Address('ff02::1:ff00:0'))


def next_hop(destination):
    address = IPv6Address(destination)
    return address if address.is_link_local or address in ON_LINK else ROUTER


def solicited_node(target):
    return IPv6Address(BASE | (int(IPv6Address(target)) & 0xffffff))


def resolve(destination, cache):
    target = next_hop(destination)
    # Preconfigured on-link prefix and one reachable default router.
    # Cache represents already usable entries; no actual packets or timers.
    return target, None if target in cache else solicited_node(target)


cases = [
    ('2001:db8:1::12:3456', '2001:db8:1::12:3456', 'ff02::1:ff12:3456'),
    ('2001:db8:2::12:3456', 'fe80::1', 'ff02::1:ff00:1'),
    ('fe80::abcd', 'fe80::abcd', 'ff02::1:ff00:abcd'),
    ('2001:db8:1::ff:ffff', '2001:db8:1::ff:ffff', 'ff02::1:ffff:ffff'),
]
for dst, target, group in cases:
    assert resolve(dst, set()) == (IPv6Address(target), IPv6Address(group))
    assert resolve(dst, {IPv6Address(target)}) == (IPv6Address(target), None)
assert solicited_node('2001:db8:1::12:3456') == solicited_node('2001:db8:1:0:abcd::12:3456')
assert IPv6Network('ff02::1:ff00:0/104').num_addresses == 2**24
print('ndp: 10/10')
