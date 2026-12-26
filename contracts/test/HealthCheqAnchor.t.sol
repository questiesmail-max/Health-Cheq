// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Thanaphat Chatsungnoen
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {HealthCheqAnchor} from "../src/HealthCheqAnchor.sol";

contract HealthCheqAnchorTest is Test {
    HealthCheqAnchor private anchors = new HealthCheqAnchor();
    bytes32 private constant HEAD = keccak256("chain head");

    function test_anchorStoresTheTimeAndEmits() public {
        vm.warp(1_800_000_000);
        vm.expectEmit(address(anchors));
        emit HealthCheqAnchor.Anchored(address(this), HEAD, 7);
        anchors.anchor(HEAD, 7);
        assertEq(anchors.anchoredAt(HEAD), 1_800_000_000);
    }

    function test_duplicateHeadReverts() public {
        anchors.anchor(HEAD, 7);
        vm.expectRevert(abi.encodeWithSelector(HealthCheqAnchor.AlreadyAnchored.selector, HEAD));
        anchors.anchor(HEAD, 8);
    }
}
