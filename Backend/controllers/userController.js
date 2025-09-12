const User = require("../models/User");

const createOrGetUser = async (req, res) => {
  try {
    const { username, avatar, ranking } = req.body;

    let user = await User.findOne({ username });

    if (!user) {
      user = new User({ username, avatar, ranking });
      await user.save();
    }

    // Optionally set a login cookie here
    res.cookie("isLoggedIn", true, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    return res.json({ success: true, user });
  } catch (err) {
    console.error("createOrGetUser error:", err);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

module.exports = { createOrGetUser };
