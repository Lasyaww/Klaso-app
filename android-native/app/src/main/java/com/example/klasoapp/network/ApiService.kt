package com.example.klasoapp.network

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import retrofit2.http.Body
import retrofit2.http.POST

@Serializable
data class LoginRequest(
    val email: String,
    val password: String,
    val role: String
)

@Serializable
data class UserData(
    val id: Int = 0,
    @SerialName("full_name") val fullName: String = "",
    val email: String = "",
    val role: String = "",
    @SerialName("reg_no") val regNo: String? = null,
    val department: String? = null,
    val year: String? = null,
    val section: String? = null,
    val designation: String? = null,
    @SerialName("profile_pic") val profilePic: String? = null
)

@Serializable
data class LoginResponse(
    @SerialName("access_token") val accessToken: String,
    @SerialName("token_type") val tokenType: String,
    val user: UserData
)

interface ApiService {
    @POST("auth/login")
    suspend fun login(@Body request: LoginRequest): LoginResponse
}
