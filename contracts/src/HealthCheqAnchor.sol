// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Thanaphat Chatsungnoen
pragma solidity ^0.8.28;

/// @notice Records when a chain head was first seen. It holds hashes only, never patient data.
contract HealthCheqAnchor {
    /// @notice The block time a head was anchored, or 0 if it never was.
    mapping(bytes32 head => uint256 time) public anchoredAt;

    event Anchored(address indexed clinic, bytes32 head, uint64 count);

    error AlreadyAnchored(bytes32 head);

    /// @param head The hash of the newest record.
    /// @param count How many records the chain holds up to that head.
    function anchor(bytes32 head, uint64 count) external {
        if (anchoredAt[head] != 0) revert AlreadyAnchored(head);
        anchoredAt[head] = block.timestamp;
        emit Anchored(msg.sender, head, count);
    }
}
