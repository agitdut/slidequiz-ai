// Sample lecture material (English) used by the "Use sample lecture" button
// and by the automated tests. Topic: the OSI model — definitions, functions,
// numbers and comparisons, so both the Groq path and the offline fallback
// have good material to work with.
const SAMPLE_TEXT = `The OSI Model: Seven Layers of Network Communication

The Open Systems Interconnection (OSI) model is a conceptual framework that
describes how data moves through a network in seven distinct layers. Each
layer has a specific function, and each layer provides services to the layer
above it while relying on the layer below it.

1. Physical Layer. The physical layer is responsible for transmitting raw
bits over a physical medium such as copper cables, fiber optics, or radio
waves. It defines voltages, data rates, and the physical connectors. Common
hardware at this layer includes cables, hubs, and repeaters.

2. Data Link Layer. The data link layer is responsible for reliable transfer
of data between two directly connected nodes. It packages bits into frames
and handles error detection using the Frame Check Sequence. The MAC address
is used at this layer to identify devices on a local network. Switches
operate at the data link layer.

3. Network Layer. The network layer is responsible for routing packets
across multiple networks from source to destination. Routers operate at the
network layer, and the Internet Protocol (IP) is the most important protocol
here. IP addresses are logical addresses used for routing, and each packet
carries a source and a destination IP address.

4. Transport Layer. The transport layer ensures reliable delivery of data
between end systems. The Transmission Control Protocol (TCP) provides
reliable, ordered delivery with error checking and retransmission, while the
User Datagram Protocol (UDP) is faster but unreliable and does not
retransmit lost packets. TCP is used by HTTP and email, whereas UDP is used
by video streaming and online games.

5. Session Layer. The session layer establishes, manages, and terminates
connections between applications. It is responsible for dialog control and
synchronization, for example by adding checkpoints so a transfer can resume
after an interruption.

6. Presentation Layer. The presentation layer is responsible for translating,
encrypting, and compressing data so that applications can understand it.
Data formats such as JPEG, GIF, and MPEG are handled at this layer, as well
as encryption protocols like TLS.

7. Application Layer. The application layer is the layer closest to the end
user. It provides network services directly to applications, for example
web browsing with HTTP on port 80, secure web browsing with HTTPS on port
443, file transfer with FTP on port 21, and email with SMTP on port 25.

Encapsulation. As data travels down the layers on the sending device, each
layer adds its own header. The data link layer adds a frame, the network
layer adds a packet, and the transport layer adds a segment. On the receiving
device, each layer removes its own header in reverse order.

OSI versus TCP/IP. The TCP/IP model has only four layers: network access,
internet, transport, and application. The OSI model is mainly a teaching and
reference tool, while the TCP/IP model is the model actually used by the
internet today. A common exam fact is that the OSI model has seven layers
and the TCP/IP model has four layers.
`;

module.exports = { SAMPLE_TEXT };
