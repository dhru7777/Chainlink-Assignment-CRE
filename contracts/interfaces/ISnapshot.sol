// SPDX-License-Identifier: MIT

// This is the interface the assignment asked for — Record struct with token, price, blockNumber and timestamp.
// I kept it as a standalone interface so my main contract can inherit it cleanly.
pragma solidity ^0.8.0;

interface ISnapshot {
    struct Record {
        string  token;
        uint256 price;
        uint256 blockNumber;
        uint256 timestamp;
    }
}
