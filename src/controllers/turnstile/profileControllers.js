import profileModels from "../../models/turnstile/profileModels.js";


const list = async (req, res) => {
    try {
        const profileList = await profileModels.list()

        return res.status(200).json(profileList)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}

export default {
    list
}