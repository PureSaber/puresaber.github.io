def slow_ack(cwnd, newly_acked, smss):
    return cwnd + min(newly_acked, smss)


def round_step(cwnd, threshold, smss):
    # Full window sent and acknowledged, no loss, rwnd not limiting.
    # All examples below reach the threshold exactly; choose CA at equality.
    return min(2 * cwnd, threshold) if cwnd < threshold else cwnd + smss


def timeout(flight, smss):
    # First timer-detected loss of this segment; select the RFC upper bounds.
    return smss, max(flight // 2, 2 * smss)


def budget(cwnd, rwnd, flight):
    return max(0, min(cwnd, rwnd) - flight)


w = 2000
history = [w]
for _ in range(4):
    w = round_step(w, 8000, 1000)
    history.append(w)
assert history == [2000, 4000, 8000, 9000, 10000]
assert slow_ack(2000, 400, 1000) == 2400
assert slow_ack(2000, 2000, 1000) == 3000
assert timeout(4000, 1000) == (1000, 2000)
assert timeout(10000, 1000) == (1000, 5000)
assert budget(10000, 4000, 4000) == 0
assert budget(10000, 4000, 1000) == 3000
assert budget(1000, 4000, 4000) == 0
assert round_step(1000, 2000, 1000) == 2000
assert round_step(2000, 2000, 1000) == 3000
print('congestion: 10/10')
