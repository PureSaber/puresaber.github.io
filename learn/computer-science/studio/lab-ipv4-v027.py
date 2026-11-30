from ipaddress import IPv4Address, IPv4Network, IPv4Interface, collapse_addresses


def subnet():
    interface = IPv4Interface('192.0.2.77/26')
    net = interface.network
    assert str(net) == '192.0.2.64/26'
    assert str(net.netmask) == '255.255.255.192'
    assert net.num_addresses == 64
    assert str(net.broadcast_address) == '192.0.2.127'
    hosts = list(net.hosts())
    assert (str(hosts[0]), str(hosts[-1]), len(hosts)) == ('192.0.2.65', '192.0.2.126', 62)
    for ip, want in [('192.0.2.63', False), ('192.0.2.64', True),
                     ('192.0.2.126', True), ('192.0.2.127', True),
                     ('192.0.2.128', False)]:
        assert (IPv4Address(ip) in net) == want
    def collapse(*prefixes):
        return [str(n) for n in collapse_addresses(map(IPv4Network, prefixes))]
    assert collapse('192.0.2.0/26', '192.0.2.64/26') == ['192.0.2.0/25']
    assert collapse('192.0.2.64/26', '192.0.2.128/26') == ['192.0.2.64/26', '192.0.2.128/26']
    assert IPv4Network('192.0.2.0/31').num_addresses == 2
    assert IPv4Network('192.0.2.77/32').num_addresses == 1
    print('subnet: 14/14')


def feedback(reason, *, icmp_error=False, ip_group=False, link_group=False,
             noninitial=False, invalid_source=False):
    # Classification only: the reason is supplied, not inferred from a packet.
    if reason == 'forwarded':
        return None
    candidate = {'ttl': (11, 0), 'no_route': (3, 0)}[reason]
    if any((icmp_error, ip_group, link_group, noninitial, invalid_source)):
        return None
    return candidate


def icmp():
    cases = [('ttl', {}, (11, 0)), ('no_route', {}, (3, 0)),
             ('forwarded', {}, None), ('ttl', {'icmp_error': True}, None),
             ('ttl', {'ip_group': True}, None), ('no_route', {'link_group': True}, None),
             ('ttl', {'noninitial': True}, None), ('no_route', {'invalid_source': True}, None)]
    for reason, flags, want in cases:
        assert feedback(reason, **flags) == want
    print('icmp: 8/8')


if __name__ == '__main__':
    subnet()
    icmp()
