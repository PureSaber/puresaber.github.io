def ipv4_fragments(payload, mtu, df=False):
    # Initial unfragmented IPv4 datagram, fixed 20-byte header, no options.
    if payload + 20 <= mtu:
        return [(0, payload, 0)]
    if df:
        return None
    chunk = ((mtu - 20) // 8) * 8
    result = []
    offset = 0
    while payload - offset + 20 > mtu:
        result.append((offset // 8, chunk, 1))
        offset += chunk
    result.append((offset // 8, payload - offset, 0))
    return result


def ipv6_discover(mtus):
    # Fixed path, valid feedback always delivered, no fragmentation.
    estimate = mtus[0]
    history = [estimate]
    for mtu in mtus[1:]:
        if estimate > mtu:
            estimate = mtu
            history.append(estimate)
    return history


def update_v6(estimate, reported, matches):
    # Only a validated PTB may reduce the estimate; never increase it.
    return min(estimate, reported) if matches and reported >= 1280 else estimate


assert ipv4_fragments(1980, 1500) == [(0, 1480, 1), (185, 500, 0)]
assert ipv4_fragments(1980, 1500, True) is None
assert ipv4_fragments(1480, 1500, True) == [(0, 1480, 0)]
assert ipv4_fragments(1981, 1501) == [(0, 1480, 1), (185, 501, 0)]
assert ipv6_discover([1500, 1400, 1280]) == [1500, 1400, 1280]
assert ipv6_discover([1500, 1600]) == [1500]
assert update_v6(1500, 1400, True) == 1400
assert update_v6(1400, 1500, True) == 1400
assert update_v6(1500, 1200, True) == 1500
assert update_v6(1500, 1400, False) == 1500
print('mtu: 10/10')
